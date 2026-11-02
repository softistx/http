/**
 * The emitted document rewritten from the marks `marks.ts` lists: each header
 * marked `x-nxgt-component` and each reply an operation marks in
 * `x-nxgt-responses` moved once under `components`, a `$ref` in its place,
 * and the servers an operation marks set on its path item. Every mark is taken
 * off. The first of two components of one name is the component; one that
 * differs from it stays inline, and the caller reports the conflict. A
 * `x-nxgt-component` left anywhere but on a response header is reported.
 */
import { type Document, rewriteDocument } from './document-text';
import {
	COMPONENT_EXTENSION,
	isMark,
	marksOf,
	RESPONSES_EXTENSION,
	SERVERS_EXTENSION,
	type Server,
} from './marks';

type Obj = Record<string, unknown>;
const isObj = (value: unknown): value is Obj =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

export type Problem =
	| { kind: 'headers' | 'responses' | 'misplaced'; name: string }
	| { kind: 'server'; path: string; url: string };

/** Canonical text of a value, whatever the order of its keys. */
function canonical(value: unknown): string {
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

/** Moves `value` to `components[kind][name]`; false when another one is there. */
function hoist(
	components: Obj,
	kind: 'headers' | 'responses',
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
	return canonical(held) === canonical(value);
}

/** Each operation of each path item, with its path. */
function* operations(paths: Obj): Generator<[string, Obj, Obj]> {
	for (const [path, item] of Object.entries(paths)) {
		if (!isObj(item)) continue;
		for (const operation of Object.values(item)) {
			if (isObj(operation)) yield [path, item, operation];
		}
	}
}

function hoistHeaders(
	paths: Obj,
	components: Obj,
	problems: Problem[],
): boolean {
	let changed = false;
	for (const [, , operation] of operations(paths)) {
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
					problems.push({ kind: 'headers', name });
				}
				changed = true;
			}
		}
	}
	return changed;
}

function hoistResponses(
	paths: Obj,
	components: Obj,
	problems: Problem[],
): boolean {
	let changed = false;
	for (const [, , operation] of operations(paths)) {
		const replies = operation['responses'];
		if (!isObj(replies)) continue;
		// One mark for each operation merged into this one by @sharedRoute.
		for (const key of marksOf(operation, RESPONSES_EXTENSION)) {
			const marked = operation[key];
			if (!isObj(marked)) continue;
			for (const [status, name] of Object.entries(marked)) {
				const reply = replies[status];
				if (typeof name !== 'string' || !isObj(reply)) continue;
				const ref = `#/components/responses/${name}`;
				if (reply['$ref'] === ref) continue;
				if (reply['$ref'] !== undefined) {
					// Merged into one reply by another shared response.
					problems.push({ kind: 'responses', name });
				} else if (hoist(components, 'responses', name, reply)) {
					replies[status] = { $ref: ref };
					changed = true;
				} else {
					problems.push({ kind: 'responses', name });
				}
			}
		}
	}
	return changed;
}

/** The servers the operations of each path item mark, once each. */
function setServers(paths: Obj, problems: Problem[]): boolean {
	const found = new Map<string, Server[]>();
	for (const [path, , operation] of operations(paths)) {
		const held = found.get(path) ?? [];
		// One mark for each operation merged into this one by @sharedRoute.
		for (const key of marksOf(operation, SERVERS_EXTENSION)) {
			const marked = operation[key];
			if (!Array.isArray(marked)) continue;
			for (const server of marked as Server[]) {
				const same = held.find(({ url }) => url === server.url);
				if (same === undefined) held.push(server);
				else if (canonical(same) !== canonical(server)) {
					problems.push({ kind: 'server', path, url: server.url });
				}
			}
		}
		if (held.length > 0) found.set(path, held);
	}
	for (const [path, servers] of found) {
		(paths[path] as Obj)['servers'] = servers;
	}
	return found.size > 0;
}

/** Takes every mark off the document; the names a header mark was left on. */
function takeMarks(value: unknown, left: string[]): boolean {
	let taken = false;
	if (Array.isArray(value)) {
		for (const item of value) taken = takeMarks(item, left) || taken;
	} else if (isObj(value)) {
		for (const mark of Object.keys(value).filter(isMark)) {
			if (mark === COMPONENT_EXTENSION) left.push(String(value[mark]));
			delete value[mark];
			taken = true;
		}
		for (const item of Object.values(value)) {
			taken = takeMarks(item, left) || taken;
		}
	}
	return taken;
}

/** The document's text rewritten; `problems` gets each thing refused. */
export function withComponents(content: string, problems: Problem[]): string {
	return rewriteDocument(content, (document: Document) => {
		const paths = document['paths'];
		if (!isObj(paths)) return false;
		const components = (
			isObj(document['components']) ? document['components'] : {}
		) as Obj;
		// Headers first: a shared response holds them as `$ref`s.
		const headers = hoistHeaders(paths, components, problems);
		const responses = hoistResponses(paths, components, problems);
		setServers(paths, problems);
		if (headers || responses) document['components'] = components;
		const misplaced: string[] = [];
		const taken = takeMarks(document, misplaced);
		for (const name of misplaced) problems.push({ kind: 'misplaced', name });
		return taken;
	});
}
