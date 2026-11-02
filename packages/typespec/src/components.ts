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
	getNamespaceFullName,
	getService,
	type Model,
	type ModelProperty,
	type Operation,
	type Program,
	serializeValueAsJson,
	type Type,
} from '@typespec/compiler';
import { $ } from '@typespec/compiler/typekit';
import { getAllHttpServices } from '@typespec/http';
import { setExtension } from '@typespec/openapi';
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

/**
 * What one service asks of its document. `routes` are its `verb path`
 * pairs: the emitted document says which service it is by the routes it
 * holds, since `@typespec/openapi3` writes it through `writeFile` alone.
 */
export type ServicePlan = {
	/** The service namespace's full name, which a multi-service file name carries. */
	name: string;
	title: string | undefined;
	routes: Set<string>;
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
function variableEnum(type: Type): string[] | undefined {
	switch (type.kind) {
		case 'String':
			return [type.value];
		case 'Enum':
			return [...type.members.values()].map((member) =>
				String(member.value ?? member.name),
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

/** Whether a type is a string, as `@server`'s variable must be. */
function isStringType(program: Program, type: Type): boolean {
	switch (type.kind) {
		case 'String':
			return true;
		case 'Scalar':
			return $(program).type.isAssignableTo(
				type,
				$(program).builtin.string,
				type,
			);
		case 'Enum':
			return [...type.members.values()].every(
				(member) =>
					member.value === undefined || typeof member.value === 'string',
			);
		case 'Union':
			return [...type.variants.values()].every((variant) =>
				isStringType(program, variant.type),
			);
		default:
			return false;
	}
}

/** `@server`'s parameters: a property's default is the variable's, its doc the description. */
function serverVariables(
	program: Program,
	target: Operation,
	parameters: Model,
): Record<string, ServerVariable> {
	const variables: Record<string, ServerVariable> = {};
	for (const [name, property] of parameters.properties) {
		if (!isStringType(program, property.type)) {
			$lib.reportDiagnostic(program, {
				code: 'path-server-invalid-variable',
				format: { operation: target.name, variable: name },
				target: property,
			});
			continue;
		}
		const description = getDoc(program, property);
		const values = variableEnum(property.type);
		variables[name] = {
			default:
				property.defaultValue === undefined
					? ''
					: String(
							serializeValueAsJson(
								program,
								property.defaultValue,
								property.type,
							),
						),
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
	const variables =
		parameters === undefined
			? {}
			: serverVariables(program, target, parameters);
	for (const [, variable] of url.matchAll(/\{([^}]+)\}/g)) {
		if (variable !== undefined && !(variable in variables)) {
			// A variable refused above is reported once, not again as missing.
			if (parameters?.properties.has(variable)) continue;
			$lib.reportDiagnostic(program, {
				code: 'path-server-missing-variable',
				format: { operation: target.name, url, variable },
				target: context.getArgumentTarget(0) ?? target,
			});
		}
	}
	const map = program.stateMap($lib.stateKeys.pathServers);
	const servers: Server[] = map.get(target) ?? [];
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

/** Canonical text of a value, whatever the order of its keys. */
export function canonical(value: unknown): string {
	return JSON.stringify(value, (_, held: unknown) =>
		typeof held === 'object' && held !== null && !Array.isArray(held)
			? Object.fromEntries(
					Object.entries(held).sort(([left], [right]) =>
						left < right ? -1 : 1,
					),
				)
			: held,
	);
}

/**
 * What the marked decorators ask of each service's document. A model whose
 * replies have several statuses (`@statusCode code: 400 | 404`) gets one
 * component per status, `Name400` and `Name404`: their descriptions differ.
 */
export function componentsPlan(program: Program): ServicePlan[] {
	const names = program.stateMap($lib.stateKeys.sharedResponses);
	const pathServers = program.stateMap($lib.stateKeys.pathServers);
	if (names.size === 0 && pathServers.size === 0) return [];
	const [services] = getAllHttpServices(program);
	const statuses = new Map<Type, Set<string>>();
	for (const service of services) {
		for (const { responses } of service.operations) {
			for (const reply of responses) {
				const status = statusKey(reply.statusCodes);
				if (status === undefined || !names.has(reply.type)) continue;
				statuses.set(
					reply.type,
					(statuses.get(reply.type) ?? new Set()).add(status),
				);
			}
		}
	}
	const reported = new Set<string>();
	return services.map((service) => {
		const plan: ServicePlan = {
			name: getNamespaceFullName(service.namespace),
			title: getService(program, service.namespace)?.title,
			routes: new Set(),
			responses: [],
			servers: new Map(),
		};
		for (const { operation, path, verb, responses } of service.operations) {
			plan.routes.add(`${verb} ${path}`);
			for (const reply of responses) {
				const name = names.get(reply.type);
				const status = statusKey(reply.statusCodes);
				if (typeof name !== 'string' || status === undefined) continue;
				const several = (statuses.get(reply.type)?.size ?? 0) > 1;
				plan.responses.push({
					name: several ? `${name}${status}` : name,
					path,
					verb,
					status,
				});
			}
			const servers: Server[] | undefined = pathServers.get(operation);
			if (servers === undefined) continue;
			const held = plan.servers.get(path) ?? [];
			for (const server of servers) {
				const same = held.find(({ url }) => url === server.url);
				if (same === undefined) {
					held.push(server);
				} else if (canonical(same) !== canonical(server)) {
					const key = `${operation.name} ${path} ${server.url}`;
					if (reported.has(key)) continue;
					reported.add(key);
					$lib.reportDiagnostic(program, {
						code: 'path-server-conflict',
						format: { operation: operation.name, url: server.url, path },
						target: operation,
					});
				}
			}
			plan.servers.set(path, held);
		}
		return plan;
	});
}
