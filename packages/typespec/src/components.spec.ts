/**
 * `@sharedResponse`, `@sharedHeader` and `@pathServer`, on the program in
 * `test/programs/components.tsp`, emitted by `@nxgt/typespec` into a scratch
 * folder: what lands under `components`, the `$ref` at each use, the
 * `servers` of one path item, and what the library refuses.
 */
import { afterAll, expect, it } from 'bun:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, NodeHost } from '@typespec/compiler';
import { parse } from 'yaml';

const main = fileURLToPath(
	new URL('../test/programs/components.tsp', import.meta.url),
);
const dirs: string[] = [];
afterAll(() =>
	Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true }))),
);

type Doc = Record<string, any>;

async function emit(
	file = main,
	version = '3.1.0',
	emitter = '@nxgt/typespec',
): Promise<{ doc: Doc; codes: string[]; messages: string[] }> {
	const output = await mkdtemp(join(tmpdir(), 'nxgt-components-'));
	dirs.push(output);
	const program = await compile(NodeHost, file, {
		emit: [emitter],
		options: {
			[emitter]: {
				'emitter-output-dir': output,
				'openapi-versions': [version],
				'output-file': 'openapi.yaml',
			},
		},
	});
	let doc: Doc = {};
	try {
		doc = parse(await readFile(join(output, 'openapi.yaml'), 'utf8'));
	} catch {}
	return {
		doc,
		codes: program.diagnostics.map(({ code }) => code),
		messages: program.diagnostics.map(({ message }) => message),
	};
}

/** A variant of the program, written beside it so `@nxgt/typespec` resolves. */
async function variant(source: string): Promise<string> {
	const file = fileURLToPath(
		new URL(`../test/programs/_components-${dirs.length}.tsp`, import.meta.url),
	);
	await writeFile(file, source);
	dirs.push(file);
	return file;
}

for (const version of ['3.1.0', '3.2.0']) {
	it(`emits a shared response and header once, with a $ref at each use, in ${version}`, async () => {
		const { doc, codes } = await emit(main, version);
		expect(codes).toEqual([]);
		for (const [path, verb] of [
			['/items', 'get'],
			['/users', 'get'],
			['/users', 'post'],
		] as const) {
			expect(doc['paths'][path][verb].responses['401']).toEqual({
				$ref: '#/components/responses/Unauthorized',
			});
		}
		expect(doc['components'].responses.Unauthorized).toEqual({
			description: 'Access is unauthorized.',
			headers: { 'cache-control': { $ref: '#/components/headers/NoStore' } },
			content: {
				'application/json': {
					schema: { $ref: '#/components/schemas/Unauthorized' },
				},
			},
		});
		expect(doc['components'].headers.NoStore).toEqual({
			required: true,
			schema: { type: 'string', enum: ['no-store'] },
		});
		expect(JSON.stringify(doc)).not.toContain('x-nxgt');
	});
}

it('puts servers on the one path item, and leaves the document its own', async () => {
	const { doc } = await emit();
	expect(doc['paths']['/users'].servers).toEqual([
		{ url: 'https://users.example.com', description: 'Users' },
	]);
	expect(doc['paths']['/items'].servers).toBeUndefined();
	expect(doc['paths']['/plain'].servers).toBeUndefined();
	expect(doc['servers']).toEqual([
		{ url: 'https://api.example.com', description: 'Main', variables: {} },
	]);
});

it('leaves a response that is not shared inline', async () => {
	const { doc } = await emit();
	expect(doc['paths']['/plain'].get.responses['200'].description).toBe(
		'The request has succeeded.',
	);
});

it('writes the variables of a path server, as @server does', async () => {
	const file = await variant(`
import "@typespec/http";
import "@nxgt/typespec";
using Http;
using Nxgt;
@service namespace Vars;
@route("/jmap")
@pathServer("{origin}{basePath}", "Mail", {
  @doc("The mail origin") origin: string = "https://mail.example.com",
  @doc("Where it is mounted") basePath: "/jmap" | "/mail" = "/jmap",
  retries: int32 = 3,
  bare: string,
})
@get op session(): string;
@route("/jmap")
@pathServer("{origin}{basePath}", "Mail", {
  @doc("The mail origin") origin: string = "https://mail.example.com",
  @doc("Where it is mounted") basePath: "/jmap" | "/mail" = "/jmap",
  retries: int32 = 3,
  bare: string,
})
@post op push(): string;
`);
	const { doc, codes } = await emit(file);
	expect(codes).toEqual([]);
	expect(doc['paths']['/jmap'].servers).toEqual([
		{
			url: '{origin}{basePath}',
			description: 'Mail',
			variables: {
				origin: {
					default: 'https://mail.example.com',
					description: 'The mail origin',
				},
				basePath: {
					default: '/jmap',
					description: 'Where it is mounted',
					enum: ['/jmap', '/mail'],
				},
				retries: { default: 3 },
				bare: { default: '' },
			},
		},
	]);
});

it('adds the servers of operations sharing a path, once each', async () => {
	const file = await variant(`
import "@typespec/http";
import "@nxgt/typespec";
using Http;
using Nxgt;
@service namespace Shared;
@route("/p") @pathServer("https://a.example.com", "A") @get op one(): string;
@route("/p") @pathServer("https://a.example.com", "A") @pathServer("https://b.example.com") @post op two(): string;
`);
	const { doc, codes } = await emit(file);
	expect(codes).toEqual([]);
	expect(doc['paths']['/p'].servers).toEqual([
		{ url: 'https://a.example.com', description: 'A' },
		{ url: 'https://b.example.com' },
	]);
});

it('refuses one server URL defined twice on a path, and emits nothing', async () => {
	const file = await variant(`
import "@typespec/http";
import "@nxgt/typespec";
using Http;
using Nxgt;
@service namespace Clash;
@route("/q") @pathServer("https://a.example.com", "A") @get op three(): string;
@route("/q") @pathServer("https://a.example.com", "Other") @post op four(): string;
`);
	const { doc, codes } = await emit(file);
	expect(codes).toEqual(['@nxgt/typespec/path-server-conflict']);
	expect(doc).toEqual({});
});

it('leaves a request header a parameter, without the mark', async () => {
	const { doc } = await emit();
	expect(doc['paths']['/plain'].get.parameters).toEqual([
		{
			name: 'x-trace',
			in: 'header',
			required: false,
			schema: { type: 'string' },
		},
	]);
});

it('refuses two responses of one name that differ, and keeps both inline', async () => {
	const file = await variant(`
import "@typespec/http";
import "@nxgt/typespec";
using Http;
using Nxgt;
@service namespace Clash;
@sharedResponse("Failure") @error model A { @statusCode code: 400; a: string; }
@sharedResponse("Failure") @error model B { @statusCode code: 400; b: string; }
@route("/a") @get op a(): A;
@route("/b") @get op b(): B;
`);
	const { codes, messages, doc } = await emit(file);
	expect(codes).toEqual(['@nxgt/typespec/shared-component-conflict']);
	expect(messages[0]).toContain('Failure');
	expect(doc['paths']['/b'].get.responses['400'].$ref).toBeUndefined();
});

it('refuses a name OpenAPI does not allow for a component', async () => {
	const file = await variant(`
import "@typespec/http";
import "@nxgt/typespec";
using Http;
using Nxgt;
@service namespace Bad;
@sharedResponse("not ok") @error model A { @statusCode code: 400; }
@route("/a") @get op a(): A;
`);
	expect((await emit(file)).codes).toContain(
		'@nxgt/typespec/invalid-component-name',
	);
});

it('refuses to be emitted by @typespec/openapi3, which would write them inline', async () => {
	const { codes } = await emit(main, '3.1.0', '@typespec/openapi3');
	expect(codes).toContain('@nxgt/typespec/shared-needs-nxgt-emitter');
});
