/**
 * The RFC 9457 problem replies of `lib/problems.tsp`, compiled from the
 * `problems` fixture: served as `application/problem+json`, the `Problem`
 * open to extension members, and the nxgt envelope unchanged beside them.
 */
import { describe, expect, it } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { spec, VERSIONS } from '../test/generate';

describe.each([...VERSIONS])('OpenAPI %s', (version) => {
	const load = async () =>
		parse(await readFile(spec('problems', version), 'utf8'));

	it('serves each problem reply as problem+json', async () => {
		const doc = await load();
		const read = doc.paths['/articles/{id}'].get.responses;
		expect(Object.keys(read).sort()).toEqual(['200', '401', '403', '404']);
		for (const status of ['401', '403', '404']) {
			expect(Object.keys(read[status].content)).toEqual([
				'application/problem+json',
			]);
		}
		expect(read['401'].headers['WWW-Authenticate']).toBeDefined();
		const update = doc.paths['/articles/{id}'].put.responses;
		expect(Object.keys(update).sort()).toEqual([
			'200',
			'400',
			'409',
			'422',
			'503',
		]);
		expect(update['503'].headers['Retry-After']).toBeDefined();
		expect(Object.keys(update['422'].content)).toEqual([
			'application/problem+json',
		]);
	});

	it('declares Problem open to extension members', async () => {
		const { schemas } = (await load()).components;
		expect(schemas.Problem.required).toEqual(['title', 'status']);
		expect(Object.keys(schemas.Problem.properties)).toEqual([
			'type',
			'title',
			'status',
			'detail',
			'instance',
		]);
		expect(schemas.Problem.additionalProperties).toEqual({});
		expect(JSON.stringify(schemas.CodedProblem)).toContain('code');
	});

	it('leaves the nxgt envelope as it was', async () => {
		const legacy = (await load()).paths['/legacy/{id}'].get.responses;
		expect(Object.keys(legacy['404'].content)).toEqual(['application/json']);
	});
});
