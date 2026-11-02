/**
 * The emitted document rewritten from `componentsPlan`: each header marked
 * `x-nxgt-component` and each reply of a shared response moved once under
 * `components`, a `$ref` in its place, and the servers of a path item set.
 * Two components of one name that differ are a conflict: both stay inline,
 * and the caller reports it.
 */
import { COMPONENT_EXTENSION, type ComponentsPlan } from './components';
import { type Document, rewriteDocument } from './document-text';

type Obj = Record<string, unknown>;
const isObj = (value: unknown): value is Obj =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

export type Conflict = { kind: 'headers' | 'responses'; name: string };

/** Moves `value` to `components[kind][name]`; false when another one is there. */
function hoist(
	components: Obj,
	kind: Conflict['kind'],
	name: string,
	value: unknown,
): boolean {
	if (!isObj(components[kind])) components[kind] = {};
	const group = components[kind] as Obj;
	const held = group[name];
	if (held === undefined) {
		group[name] = value;
		return true;
	}
	return JSON.stringify(held) === JSON.stringify(value);
}

/** A request header is a parameter, which has no component here: the mark goes. */
function dropMarksOnParameters(operation: Obj): boolean {
	let changed = false;
	const parameters = operation['parameters'];
	if (!Array.isArray(parameters)) return false;
	for (const parameter of parameters) {
		if (isObj(parameter) && COMPONENT_EXTENSION in parameter) {
			delete parameter[COMPONENT_EXTENSION];
			changed = true;
		}
	}
	return changed;
}

function hoistHeaders(
	paths: Obj,
	components: Obj,
	conflicts: Conflict[],
): boolean {
	let changed = false;
	for (const item of Object.values(paths).filter(isObj)) {
		for (const operation of Object.values(item).filter(isObj)) {
			if (dropMarksOnParameters(operation)) changed = true;
			for (const reply of Object.values(operation['responses'] ?? {})) {
				if (!isObj(reply) || !isObj(reply['headers'])) continue;
				for (const [key, header] of Object.entries(reply['headers'])) {
					if (!isObj(header)) continue;
					const name = header[COMPONENT_EXTENSION];
					if (typeof name !== 'string') continue;
					const { [COMPONENT_EXTENSION]: _, ...bare } = header;
					if (hoist(components, 'headers', name, bare)) {
						reply['headers'][key] = { $ref: `#/components/headers/${name}` };
					} else {
						// Inline, without the mark.
						reply['headers'][key] = bare;
						conflicts.push({ kind: 'headers', name });
					}
					changed = true;
				}
			}
		}
	}
	return changed;
}

function hoistResponses(
	paths: Obj,
	components: Obj,
	plan: ComponentsPlan,
	conflicts: Conflict[],
): boolean {
	let changed = false;
	for (const { name, path, verb, status } of plan.responses) {
		const item = paths[path];
		// A `QUERY` moved out of its `post` has not happened yet.
		const operation = isObj(item) ? item[verb] : undefined;
		const replies = isObj(operation) ? operation['responses'] : undefined;
		if (!isObj(replies) || !isObj(replies[status])) continue;
		if (hoist(components, 'responses', name, replies[status])) {
			replies[status] = { $ref: `#/components/responses/${name}` };
			changed = true;
		} else {
			conflicts.push({ kind: 'responses', name });
		}
	}
	return changed;
}

function setServers(paths: Obj, plan: ComponentsPlan): boolean {
	let changed = false;
	for (const [path, servers] of plan.servers) {
		const item = paths[path];
		if (!isObj(item)) continue;
		item['servers'] = servers;
		changed = true;
	}
	return changed;
}

/** The document's text rewritten; `conflicts` gets each component refused. */
export function withComponents(
	content: string,
	plan: ComponentsPlan,
	conflicts: Conflict[],
): string {
	return rewriteDocument(content, (document: Document) => {
		const paths = document['paths'];
		if (!isObj(paths)) return false;
		const components = (
			isObj(document['components']) ? document['components'] : {}
		) as Obj;
		// Headers first: a shared response holds them as `$ref`s.
		const headers = hoistHeaders(paths, components, conflicts);
		const responses = hoistResponses(paths, components, plan, conflicts);
		const servers = setServers(paths, plan);
		if (headers || responses) document['components'] = components;
		return headers || responses || servers;
	});
}
