/**
 * `@sharedResponse`, `@sharedHeader` and `@pathServer`: what the spec asks
 * to be emitted once under `components`, or on one path item. A header and
 * an operation carry their mark (`marks.ts`) until `shared-components.ts`
 * rewrites the emitted document; a response is marked at emit time
 * (`response-marks.ts`).
 */
import {
	type DecoratorContext,
	getTypeName,
	type Model,
	type ModelProperty,
	type Operation,
	type Program,
} from '@typespec/compiler';
import { setExtension } from '@typespec/openapi';
import { $lib } from './lib';
import { COMPONENT_EXTENSION, SERVERS_EXTENSION, type Server } from './marks';
import { serverVariables } from './server-variables';

/** What OpenAPI allows a component to be named. */
const COMPONENT_NAME = /^[a-zA-Z0-9._-]+$/;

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
	setExtension(
		program,
		target,
		`${SERVERS_EXTENSION}${getTypeName(target)}`,
		servers,
	);
}

/**
 * Each marked target must be emitted by `@softistx/typespec`: `@typespec/openapi3`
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
