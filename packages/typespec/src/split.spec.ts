/**
 * A spec split by tag and the helpers of `lib/helpers.tsp`, `lib/headers.tsp`
 * and `lib/problems.tsp`, compiled from the `split` fixture: the headers group
 * of the tag file is an alias, so no schema is emitted for it, and the helpers
 * emit what they promise.
 */
import { describe, expect, it } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { spec, VERSIONS } from '../test/generate';

describe.each([...VERSIONS])('OpenAPI %s', (version) => {
	const load = async () =>
		parse(await readFile(spec('split', version), 'utf8'));

	it('emits no schema for the headers group of a tag file', async () => {
		const { schemas } = (await load()).components;
		expect(Object.keys(schemas).sort()).toEqual(['Item', 'Problem']);
	});

	it('still puts the headers of the group on the reply', async () => {
		const ok = (await load()).paths['/items'].get.responses['200'];
		expect(ok.headers.ETag.required).toBe(true);
		expect(ok.headers.ETag.schema.example).toBe('"v1"');
		expect(ok.headers['X-Content-Type-Options']).toEqual({
			$ref: '#/components/headers/NosniffGuard',
		});
	});

	it('inlines Fixed as a const', async () => {
		const { headers } = (await load()).components;
		expect(headers.NosniffGuard.schema).toEqual({
			type: 'string',
			const: 'nosniff',
		});
		expect(headers.NoStore.schema).toEqual({
			type: 'string',
			const: 'no-store',
		});
	});

	it('serves NoStoreProblem as no-store problem+json', async () => {
		const doc = await load();
		const unauthorized = doc.paths['/items'].get.responses['401'];
		expect(unauthorized.headers['Cache-Control']).toEqual({
			$ref: '#/components/headers/NoStore',
		});
		expect(Object.keys(unauthorized.content)).toEqual([
			'application/problem+json',
		]);
		expect(unauthorized.content['application/problem+json'].schema).toEqual({
			$ref: '#/components/schemas/Problem',
		});
	});

	it('shares a model that is NoStoreProblem as one component', async () => {
		const doc = await load();
		const { Forbidden } = doc.components.responses;
		expect(Forbidden.headers['Cache-Control']).toBeDefined();
		for (const op of [doc.paths['/items'].get, doc.paths['/items'].delete]) {
			expect(op.responses['403']).toEqual({
				$ref: '#/components/responses/Forbidden',
			});
		}
	});
});
