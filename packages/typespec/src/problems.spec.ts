/**
 * The RFC 9457 problem replies of `lib/problems.tsp`, compiled from the
 * `problems` fixture: served as `application/problem+json`, the `Problem`
 * open to extension members, and the nxgt envelope unchanged beside them.
 */
import { describe, expect, it } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { spec, VERSIONS } from '../test/generate';
import { zProblem as zProblem31 } from '../test/generated/problems/3.1.0/zod';
import { zProblem as zProblem32 } from '../test/generated/problems/3.2.0/zod';

const zProblems = { '3.1.0': zProblem31, '3.2.0': zProblem32 };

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
		expect(schemas.Problem.required).toEqual(['status']);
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

	it('declares type and instance as URI references', async () => {
		const { properties } = (await load()).components.schemas.Problem;
		for (const member of ['type', 'instance']) {
			expect(properties[member].type).toBe('string');
			expect(properties[member].format).toBe('uri-reference');
		}
	});

	it('accepts a relative instance in the generated schema', () => {
		const zProblem = zProblems[version];
		expect(
			zProblem.safeParse({
				status: 404,
				instance: '/items/1',
				type: 'not-found',
			}).success,
		).toBe(true);
	});

	it('does not leak the template doc into the replies', async () => {
		const doc = await load();
		const replies = [
			...Object.values<any>(doc.paths['/articles/{id}'].get.responses),
			...Object.values<any>(doc.paths['/articles/{id}'].put.responses),
		];
		for (const reply of replies) {
			expect(reply.description).not.toContain('second argument');
		}
	});

	it('takes a body on the 401 and 503 aliases', async () => {
		const reply = (await load()).paths['/tagged'].get.responses;
		for (const status of ['401', '503']) {
			expect(reply[status].content['application/problem+json'].schema).toEqual({
				$ref: '#/components/schemas/TaggedProblem',
			});
		}
		expect(reply['401'].headers['WWW-Authenticate']).toBeDefined();
		expect(reply['503'].headers['Retry-After']).toBeDefined();
	});

	it('fixes the WWW-Authenticate challenge when it is Fixed', async () => {
		const doc = await load();
		const fixed = doc.paths['/bearer'].get.responses['401'];
		expect(fixed.headers['WWW-Authenticate'].schema).toMatchObject({
			type: 'string',
			const: 'Bearer',
		});
		expect(fixed.content['application/problem+json'].schema).toEqual({
			$ref: '#/components/schemas/ApiProblem',
		});
		const plain = doc.paths['/tagged'].get.responses['401'];
		expect(plain.headers['WWW-Authenticate'].schema).toEqual({
			type: 'string',
		});
	});

	it('leaves the nxgt envelope as it was', async () => {
		const legacy = (await load()).paths['/legacy/{id}'].get.responses;
		expect(Object.keys(legacy['404'].content)).toEqual(['application/json']);
	});
});
