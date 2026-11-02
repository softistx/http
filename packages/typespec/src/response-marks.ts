/**
 * Marks each operation that returns a `@sharedResponse` with the component
 * name of each such reply, by status, before `@typespec/openapi3` writes it.
 * A model whose replies have several statuses (`@statusCode code: 400 | 404`)
 * is one component per status, `Name400` and `Name404`: their descriptions
 * differ.
 */
import { getTypeName, type Program, type Type } from '@typespec/compiler';
import { getAllHttpServices } from '@typespec/http';
import { setExtension } from '@typespec/openapi';
import { $lib } from './lib';
import { RESPONSES_EXTENSION } from './marks';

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

type Services = ReturnType<typeof getAllHttpServices>[0];

/**
 * The `verb path status` of replies that `@sharedRoute` operations merge into
 * one although they differ, a shared one among them: a component cannot be
 * two responses. Each is reported, and none is marked.
 */
function mergedStatuses(program: Program, services: Services): Set<string> {
	const names = program.stateMap($lib.stateKeys.sharedResponses);
	const groups = new Map<string, Map<Type, string>>();
	const refused = new Set<string>();
	for (const service of services) {
		for (const { operation, path, verb, responses } of service.operations) {
			for (const reply of responses) {
				const status = statusKey(reply.statusCodes);
				if (status === undefined) continue;
				const key = `${verb} ${path} ${status}`;
				const held = groups.get(key) ?? new Map<Type, string>();
				held.set(reply.type, operation.name);
				groups.set(key, held);
				const shared = [...held.keys()].some((type) => names.has(type));
				if (held.size > 1 && shared && !refused.has(key)) {
					refused.add(key);
					$lib.reportDiagnostic(program, {
						code: 'shared-response-merged',
						format: { status, path, verb: verb.toUpperCase() },
						target: operation,
					});
				}
			}
		}
	}
	return refused;
}

export function markSharedResponses(program: Program): void {
	const names = program.stateMap($lib.stateKeys.sharedResponses);
	if (names.size === 0) return;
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
	const merged = mergedStatuses(program, services);
	for (const service of services) {
		for (const { operation, path, verb, responses } of service.operations) {
			const marked: Record<string, string> = {};
			for (const reply of responses) {
				const name = names.get(reply.type);
				const status = statusKey(reply.statusCodes);
				if (typeof name !== 'string' || status === undefined) continue;
				if (merged.has(`${verb} ${path} ${status}`)) continue;
				const several = (statuses.get(reply.type)?.size ?? 0) > 1;
				marked[status] = several ? `${name}${status}` : name;
			}
			if (Object.keys(marked).length > 0) {
				setExtension(
					program,
					operation,
					`${RESPONSES_EXTENSION}${getTypeName(operation)}`,
					marked,
				);
			}
		}
	}
}
