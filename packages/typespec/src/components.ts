/**
 * `@sharedResponse`, `@sharedHeader` and `@pathServer`: what the spec asks
 * to be emitted once under `components`, or on one path item. The decorators
 * only record it; `shared-components.ts` rewrites the emitted document from
 * `componentsPlan`. A response header carries `x-nxgt-component` until then,
 * the one place `@typespec/openapi3` lets a spec reach the header object.
 */
import {
	type DecoratorContext,
	getDoc,
	type Model,
	type ModelProperty,
	type Operation,
	type Program,
	serializeValueAsJson,
	type Type,
} from '@typespec/compiler';
import { setExtension } from '@typespec/openapi';
import { eachHttpOperation } from './http-operations';
import { $lib } from './lib';

/** The extension a shared header carries, with its component name. */
export const COMPONENT_EXTENSION = 'x-nxgt-component';

/** What OpenAPI allows a component to be named. */
const COMPONENT_NAME = /^[a-zA-Z0-9._-]+$/;

export type ServerVariable = {
	default: string | number | boolean;
	description?: string;
	enum?: unknown[];
};

export type Server = {
	url: string;
	description?: string;
	variables?: Record<string, ServerVariable>;
};

/** One reply of one operation that is a shared response. */
export type SharedUse = {
	name: string;
	path: string;
	verb: string;
	status: string;
};

export type ComponentsPlan = {
	responses: SharedUse[];
	servers: Map<string, Server[]>;
};

function checkedName(
	program: Program,
	target: Model | ModelProperty,
	name: string,
): string | undefined {
	if (COMPONENT_NAME.test(name)) return name;
	$lib.reportDiagnostic(program, {
		code: 'invalid-component-name',
		format: { name },
		target,
	});
	return undefined;
}

export function sharedResponse(
	context: DecoratorContext,
	target: Model,
	name?: string,
): void {
	const { program } = context;
	const checked = checkedName(program, target, name ?? target.name);
	if (checked === undefined) return;
	program.stateMap($lib.stateKeys.sharedResponses).set(target, checked);
}

export function sharedHeader(
	context: DecoratorContext,
	target: ModelProperty,
	name?: string,
): void {
	const { program } = context;
	const checked = checkedName(program, target, name ?? target.name);
	if (checked === undefined) return;
	program.stateSet($lib.stateKeys.sharedHeaders).add(target);
	setExtension(program, target, COMPONENT_EXTENSION, checked);
}

/** The values a variable may take, when its type lists them. */
function variableEnum(type: Type): unknown[] | undefined {
	switch (type.kind) {
		case 'String':
		case 'Number':
		case 'Boolean':
			return [type.value];
		case 'Enum':
			return [...type.members.values()].map(
				(member) => member.value ?? member.name,
			);
		case 'Union': {
			const values = [...type.variants.values()].map((variant) =>
				variableEnum(variant.type),
			);
			return values.every((value) => value !== undefined)
				? values.flat()
				: undefined;
		}
		default:
			return undefined;
	}
}

/** `@server`'s parameters: a property's default is the variable's, its doc the description. */
function serverVariables(
	program: Program,
	parameters: Model,
): Record<string, ServerVariable> {
	const variables: Record<string, ServerVariable> = {};
	for (const [name, property] of parameters.properties) {
		const value =
			property.defaultValue === undefined
				? ''
				: (serializeValueAsJson(
						program,
						property.defaultValue,
						property.type,
					) as ServerVariable['default']);
		const description = getDoc(program, property);
		const values = variableEnum(property.type);
		variables[name] = {
			default: value,
			...(description === undefined ? {} : { description }),
			...(values === undefined ? {} : { enum: values }),
		};
	}
	return variables;
}

export function pathServer(
	context: DecoratorContext,
	target: Operation,
	url: string,
	description?: string,
	parameters?: Model,
): void {
	const { program } = context;
	const map = program.stateMap($lib.stateKeys.pathServers);
	const servers: Server[] = map.get(target) ?? [];
	const variables =
		parameters === undefined ? {} : serverVariables(program, parameters);
	servers.push({
		url,
		...(description === undefined ? {} : { description }),
		...(Object.keys(variables).length === 0 ? {} : { variables }),
	});
	map.set(target, servers);
}

/**
 * Each marked target must be emitted by `@nxgt/typespec`: `@typespec/openapi3`
 * would write the copies, or drop the servers, without a word.
 */
export function validateComponents(program: Program): void {
	if (!(program.compilerOptions.emit ?? []).includes('@typespec/openapi3')) {
		return;
	}
	const marked: [string, string][] = [];
	for (const model of program.stateMap($lib.stateKeys.sharedResponses).keys()) {
		marked.push([(model as Model).name, '@sharedResponse']);
	}
	for (const property of program.stateSet($lib.stateKeys.sharedHeaders)) {
		marked.push([(property as ModelProperty).name, '@sharedHeader']);
	}
	for (const operation of program.stateMap($lib.stateKeys.pathServers).keys()) {
		marked.push([(operation as Operation).name, '@pathServer']);
	}
	for (const [target, decorator] of marked) {
		$lib.reportDiagnostic(program, {
			code: 'shared-needs-nxgt-emitter',
			format: { target, decorator },
			target: program.getGlobalNamespaceType(),
		});
	}
}

/** The document's status key for a reply: `200`, `4XX` or `default`. */
function statusKey(
	status: number | '*' | { start: number; end: number },
): string | undefined {
	if (typeof status === 'number') return String(status);
	if (status === '*') return 'default';
	const hundred = Math.floor(status.start / 100);
	return status.start === hundred * 100 && status.end === hundred * 100 + 99
		? `${hundred}XX`
		: undefined;
}

/** What the marked decorators ask of the emitted document. */
export function componentsPlan(program: Program): ComponentsPlan {
	const names = program.stateMap($lib.stateKeys.sharedResponses);
	const pathServers = program.stateMap($lib.stateKeys.pathServers);
	const plan: ComponentsPlan = { responses: [], servers: new Map() };
	if (names.size === 0 && pathServers.size === 0) return plan;
	eachHttpOperation(program, ({ operation, path, verb, responses }) => {
		for (const reply of responses) {
			const name = names.get(reply.type);
			const status = statusKey(reply.statusCodes);
			if (typeof name === 'string' && status !== undefined) {
				plan.responses.push({ name, path, verb, status });
			}
		}
		const servers: Server[] | undefined = pathServers.get(operation);
		if (servers === undefined) return;
		const held = plan.servers.get(path) ?? [];
		for (const server of servers) {
			const same = held.find(({ url }) => url === server.url);
			if (same === undefined) {
				held.push(server);
			} else if (JSON.stringify(same) !== JSON.stringify(server)) {
				$lib.reportDiagnostic(program, {
					code: 'path-server-conflict',
					format: { operation: operation.name, url: server.url, path },
					target: operation,
				});
			}
		}
		plan.servers.set(path, held);
	});
	return plan;
}
