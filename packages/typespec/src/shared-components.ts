/**
 * The emitted document rewritten from `componentsPlan`: each header marked
 * `x-nxgt-component` and each reply of a shared response moved once under
 * `components`, a `$ref` in its place, and the servers of a path item set.
 * The first of two components of one name is the component; one that
 * differs from it stays inline, and the caller reports the conflict. A mark
 * left anywhere but on a response header is taken off and reported. The plan
 * is the one of the service the document is: found by its routes, since the
 * emitter is handed the text alone.
 */
import { COMPONENT_EXTENSION, canonical, type ServicePlan } from './components';
import { type Document, rewriteDocument } from './document-text';

type Obj = Record<string, unknown>;
const isObj = (value: unknown): value is Obj =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

export type Problem =
	| { kind: 'headers' | 'responses' | 'misplaced'; name: string }
	| { kind: 'ambiguous' };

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
	return JSON.stringify(held) === JSON.stringify(value);
}

function hoistHeaders(
	paths: Obj,
	components: Obj,
	problems: Problem[],
): boolean {
	let changed = false;
	for (const item of Object.values(paths).filter(isObj)) {
		for (const operation of Object.values(item).filter(isObj)) {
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
	}
	return changed;
}

function hoistResponses(
	paths: Obj,
	components: Obj,
	plan: ServicePlan,
	problems: Problem[],
): boolean {
	let changed = false;
	for (const { name, path, verb, status } of plan.responses) {
		const item = paths[path];
		// A `QUERY` moved out of its `post` has not happened yet.
		const operation = isObj(item) ? item[verb] : undefined;
		const replies = isObj(operation) ? operation['responses'] : undefined;
		if (!isObj(replies) || !isObj(replies[status])) continue;
		// Another operation of a shared route got there first.
		if (replies[status]['$ref'] === `#/components/responses/${name}`) continue;
		if (hoist(components, 'responses', name, replies[status])) {
			replies[status] = { $ref: `#/components/responses/${name}` };
			changed = true;
		} else {
			problems.push({ kind: 'responses', name });
		}
	}
	return changed;
}

function setServers(paths: Obj, plan: ServicePlan): boolean {
	let changed = false;
	for (const [path, servers] of plan.servers) {
		const item = paths[path];
		if (!isObj(item)) continue;
		item['servers'] = servers;
		changed = true;
	}
	return changed;
}

const VERBS = [
	'get',
	'put',
	'post',
	'delete',
	'options',
	'head',
	'patch',
	'trace',
	'query',
];

/** The `verb path` pairs a document holds. */
function routesOf(paths: Obj): Set<string> {
	const routes = new Set<string>();
	for (const [path, item] of Object.entries(paths)) {
		if (!isObj(item)) continue;
		for (const verb of VERBS) if (verb in item) routes.add(`${verb} ${path}`);
	}
	return routes;
}

/** What the plan asks of the routes and paths of this document only. */
function restricted(plan: ServicePlan, routes: Set<string>): string {
	const paths = new Set([...routes].map((route) => route.split(' ')[1]));
	return canonical([
		plan.responses.filter(({ verb, path }) => routes.has(`${verb} ${path}`)),
		[...plan.servers].filter(([path]) => paths.has(path)),
	]);
}

/** The plan of the service this document is, or `ambiguous`. */
function planOf(
	plans: ServicePlan[],
	document: Document,
	paths: Obj,
	file: string,
): ServicePlan | 'ambiguous' | undefined {
	const routes = routesOf(paths);
	let found = plans.filter((plan) =>
		[...routes].every((r) => plan.routes.has(r)),
	);
	if (found.length > 1) {
		// With several services each document is written to a file named after its service.
		const named = found.filter((plan) =>
			file.split(/[\\/.]/).includes(plan.name),
		);
		if (named.length > 0) found = named;
	}
	if (found.length > 1) {
		const title = isObj(document['info'])
			? document['info']['title']
			: undefined;
		const titled = found.filter((plan) => plan.title === title);
		if (titled.length > 0) found = titled;
	}
	const [first] = found;
	if (first === undefined) return undefined;
	const same = found.every(
		(plan) => restricted(plan, routes) === restricted(first, routes),
	);
	return same ? first : 'ambiguous';
}

/** Takes every mark off the document; the names it was on. */
function takeMarks(value: unknown, names: string[]): void {
	if (Array.isArray(value)) {
		for (const item of value) takeMarks(item, names);
	} else if (isObj(value)) {
		if (COMPONENT_EXTENSION in value) {
			names.push(String(value[COMPONENT_EXTENSION]));
			delete value[COMPONENT_EXTENSION];
		}
		for (const item of Object.values(value)) takeMarks(item, names);
	}
}

/** The document's text rewritten; `problems` gets each thing refused. */
export function withComponents(
	content: string,
	plans: ServicePlan[],
	problems: Problem[],
	file: string,
): string {
	return rewriteDocument(content, (document: Document) => {
		const paths = document['paths'];
		if (!isObj(paths)) return false;
		const components = (
			isObj(document['components']) ? document['components'] : {}
		) as Obj;
		const plan = planOf(plans, document, paths, file);
		if (plan === 'ambiguous') problems.push({ kind: 'ambiguous' });
		// Headers first: a shared response holds them as `$ref`s.
		const headers = hoistHeaders(paths, components, problems);
		const responses =
			typeof plan === 'object'
				? hoistResponses(paths, components, plan, problems)
				: false;
		const servers = typeof plan === 'object' ? setServers(paths, plan) : false;
		if (headers || responses) document['components'] = components;
		const misplaced: string[] = [];
		takeMarks(document, misplaced);
		for (const name of misplaced) problems.push({ kind: 'misplaced', name });
		return headers || responses || servers || misplaced.length > 0;
	});
}
