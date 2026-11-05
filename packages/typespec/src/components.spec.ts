/**
 * `@sharedResponse`, `@sharedHeader` and `@pathServer`, on the program in
 * `test/programs/components.tsp`, emitted by `@softistx/typespec` into a scratch
 * folder: what lands under `components`, the `$ref` at each use, the
 * `servers` of one path item, and what the library refuses.
 */
import { afterAll, expect, it } from 'bun:test';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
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
	emitter = '@softistx/typespec',
	outputFile: string | null = 'openapi.yaml',
): Promise<{
	doc: Doc;
	docs: Record<string, Doc>;
	codes: string[];
	messages: string[];
}> {
	const output = await mkdtemp(join(tmpdir(), 'nxgt-components-'));
	dirs.push(output);
	const program = await compile(NodeHost, file, {
		emit: [emitter],
		options: {
			[emitter]: {
				'emitter-output-dir': output,
				'openapi-versions': [version],
				...(outputFile === null ? {} : { 'output-file': outputFile }),
			},
		},
	});
	const docs: Record<string, Doc> = {};
	for (const name of await readdir(output, { recursive: true })) {
		if (name.endsWith('.yaml')) {
			docs[name] = parse(await readFile(join(output, name), 'utf8'));
		}
	}
	return {
		doc: docs['openapi.yaml'] ?? {},
		docs,
		codes: program.diagnostics.map(({ code }) => code),
		messages: program.diagnostics.map(({ message }) => message),
	};
}

/** A variant of the program, written beside it so `@softistx/typespec` resolves. */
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
import "@softistx/typespec";
using Http;
using Nxgt;
@service namespace Vars;
@route("/jmap")
@pathServer("{origin}{basePath}", "Mail", {
  @doc("The mail origin") origin: string = "https://mail.example.com",
  @doc("Where it is mounted") basePath: "/jmap" | "/mail" = "/jmap",
  bare: string,
})
@get op session(): string;
@route("/jmap")
@pathServer("{origin}{basePath}", "Mail", {
  @doc("The mail origin") origin: string = "https://mail.example.com",
  @doc("Where it is mounted") basePath: "/jmap" | "/mail" = "/jmap",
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
				bare: { default: '' },
			},
		},
	]);
});

it('adds the servers of operations sharing a path, once each', async () => {
	const file = await variant(`
import "@typespec/http";
import "@softistx/typespec";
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

it('refuses one server URL defined twice on a path, keeping the first', async () => {
	const file = await variant(`
import "@typespec/http";
import "@softistx/typespec";
using Http;
using Nxgt;
@service namespace Clash;
@route("/q") @pathServer("https://a.example.com", "A") @get op three(): string;
@route("/q") @pathServer("https://a.example.com", "Other") @post op four(): string;
`);
	const { doc, codes } = await emit(file);
	expect(codes).toEqual(['@softistx/typespec/path-server-conflict']);
	expect(doc['paths']['/q'].servers).toHaveLength(1);
});

const HEAD = `
import "@typespec/http";
import "@softistx/typespec";
using Http;
using Nxgt;
`;

it('refuses a @sharedHeader outside a response header, and leaves no mark anywhere', async () => {
	const file = await variant(`${HEAD}
@service namespace Marks;
model Trace { @sharedHeader("Trace") @header("x-trace") trace?: string; }
model Plain { @sharedHeader("Plain") name: string; }
@route("/a") @get op a(...Trace): string;
@route("/b") @post op b(@body body: Plain): string;
`);
	const { doc, codes } = await emit(file);
	expect(codes).toEqual([
		'@softistx/typespec/shared-header-misplaced',
		'@softistx/typespec/shared-header-misplaced',
	]);
	expect(JSON.stringify(doc)).not.toContain('x-nxgt');
	expect(doc['components'].parameters.Trace).toEqual({
		name: 'x-trace',
		in: 'header',
		required: false,
		schema: { type: 'string' },
	});
});

it('keeps each service its own servers and responses on a path they share', async () => {
	const file = await variant(`${HEAD}
@sharedResponse @error model Gone { @statusCode code: 410; message: string; }
@service namespace A {
  @route("/p") @pathServer("https://a.example.com") @get op fromA(): string | Gone;
}
@service namespace B {
  @route("/p") @get op fromB(): string | Gone;
}
`);
	const { docs, codes } = await emit(file, '3.1.0', '@softistx/typespec', null);
	expect(codes).toEqual([]);
	const [a, b] = Object.keys(docs)
		.sort()
		.map((name) => docs[name] as Doc);
	expect(a?.['paths']['/p'].servers).toEqual([
		{ url: 'https://a.example.com' },
	]);
	expect(b?.['paths']['/p'].servers).toBeUndefined();
	// Each document has its own component.
	expect(a?.['components'].responses.Gone).toBeDefined();
	expect(b?.['components'].responses.Gone).toBeDefined();
});

const SERVICES = (body: string) => `${HEAD}${body}`;

it('keeps a dotted service name its own servers beside a plain one', async () => {
	const file = await variant(
		SERVICES(`
@service namespace A { @route("/p") @pathServer("https://a.example.com") @get op fromA(): string; }
namespace Org {
  @service namespace B { @route("/p") @pathServer("https://b.example.com") @get op fromB(): string; }
}
`),
	);
	const { docs, codes } = await emit(file, '3.1.0', '@softistx/typespec', null);
	expect(codes).toEqual([]);
	const urls = Object.values(docs).map((doc) => doc['paths']['/p'].servers);
	expect(urls.sort((l, r) => l[0].url.localeCompare(r[0].url))).toEqual([
		[{ url: 'https://a.example.com' }],
		[{ url: 'https://b.example.com' }],
	]);
});

it('gives a nested service only the servers of its own operations', async () => {
	const file = await variant(
		SERVICES(`
@service namespace Outer {
  @route("/p") @pathServer("https://outer.example.com") @get op fromOuter(): string;
  @service namespace Inner {
    @route("/p") @pathServer("https://inner.example.com") @post op fromInner(): string;
  }
}
`),
	);
	const { docs, codes } = await emit(file, '3.1.0', '@softistx/typespec', null);
	expect(codes).toEqual([]);
	const servers = Object.values(docs)
		.map((doc) => doc['paths']['/p'].servers.map((s: Doc) => s['url']))
		.sort((l, r) => l.length - r.length);
	expect(servers).toEqual([
		['https://inner.example.com'],
		['https://outer.example.com', 'https://inner.example.com'],
	]);
});

it('is not fooled by a service named like the file', async () => {
	const file = await variant(
		SERVICES(`
@service namespace openapi { @route("/p") @pathServer("https://one.example.com") @get op one(): string; }
@service namespace Other { @route("/p") @pathServer("https://two.example.com") @get op two(): string; }
`),
	);
	const { docs, codes } = await emit(file, '3.1.0', '@softistx/typespec', null);
	expect(codes).toEqual([]);
	const urls = Object.values(docs).map(
		(doc) => doc['paths']['/p'].servers[0].url,
	);
	expect(urls.sort()).toEqual([
		'https://one.example.com',
		'https://two.example.com',
	]);
});

it('refuses a URL variable that has no property, and a variable that is not a string', async () => {
	const file = await variant(`${HEAD}
@service namespace Vars;
@route("/a") @pathServer("https://{tenant}.example.com") @get op a(): string;
@route("/b") @pathServer("https://{tenant}.example.com", "B", { other: string }) @get op b(): string;
@route("/c") @pathServer("https://x.example.com:{port}", "C", { port: int32 = 443 }) @get op c(): string;
@route("/d") @pathServer("https://{r}.example.com", "D", { r: "eu" | "us" = "eu" }) @get op d(): string;
`);
	const { codes, messages } = await emit(file);
	expect(codes).toEqual([
		'@softistx/typespec/path-server-missing-variable',
		'@softistx/typespec/path-server-missing-variable',
		'@softistx/typespec/path-server-invalid-variable',
	]);
	expect(messages[0]).toBe(
		'The server URL https://{tenant}.example.com of a has {tenant}, which is not a property of its parameters. Add the variable, or take the braces out.',
	);
	expect(messages[2]).toBe(
		'The variable port of the @pathServer of c is not a string, a string enum or a union of strings: an OpenAPI server variable is a string.',
	);
});

it('compiles a status union and a shared route, one component per status', async () => {
	const file = await variant(`${HEAD}
@service namespace Valid;
@sharedResponse @error model Bad { @statusCode code: 400 | 404; message: string; }
@route("/a") @get op a(): Bad;
@route("/b") @sharedRoute @get op b1(): string | Bad;
@route("/b") @sharedRoute @get op b2(): string | Bad;
`);
	const { doc, codes } = await emit(file);
	expect(codes).toEqual([]);
	for (const path of ['/a', '/b']) {
		const replies = doc['paths'][path].get.responses;
		expect(replies['400']).toEqual({ $ref: '#/components/responses/Bad400' });
		expect(replies['404']).toEqual({ $ref: '#/components/responses/Bad404' });
	}
	expect(Object.keys(doc['components'].responses)).toEqual([
		'Bad400',
		'Bad404',
	]);
});

it('compiles a shared route whose single status is shared', async () => {
	const file = await variant(`${HEAD}
@service namespace Valid;
@sharedResponse @error model Gone { @statusCode code: 410; message: string; }
@route("/b") @sharedRoute @get op b1(): string | Gone;
@route("/b") @sharedRoute @get op b2(): string | Gone;
`);
	const { doc, codes } = await emit(file);
	expect(codes).toEqual([]);
	expect(doc['paths']['/b'].get.responses['410']).toEqual({
		$ref: '#/components/responses/Gone',
	});
});

const SERVER = (second: string) => `${HEAD}
@service namespace Clash;
@route("/q") @pathServer("{o}", "A", { o: string = "x" }) @get op one(): string;
@route("/q") @pathServer(${second}) @post op two(): string;
`;

it('refuses a server that differs only in its variables, or only in its description', async () => {
	for (const second of [
		'"{o}", "A", { o: string = "y" }',
		'"{o}", "Other", { o: string = "x" }',
	]) {
		const { codes } = await emit(await variant(SERVER(second)));
		expect(codes).toEqual(['@softistx/typespec/path-server-conflict']);
	}
});

it('merges the marks of operations that share a route', async () => {
	const file = await variant(`${HEAD}
@service namespace Merged;
@sharedResponse @error model Gone { @statusCode code: 410; message: string; }
@sharedResponse @error model Bad { @statusCode code: 400; message: string; }
@route("/m") @sharedRoute @pathServer("https://a.example.com", "A") @get op one(): string | Gone;
@route("/m") @sharedRoute @pathServer("https://b.example.com", "B") @get op two(): string | Bad;
`);
	const { doc, codes } = await emit(file);
	expect(codes).toEqual([]);
	expect(doc['paths']['/m'].servers).toEqual([
		{ url: 'https://a.example.com', description: 'A' },
		{ url: 'https://b.example.com', description: 'B' },
	]);
	const replies = doc['paths']['/m'].get.responses;
	expect(replies['410']).toEqual({ $ref: '#/components/responses/Gone' });
	expect(replies['400']).toEqual({ $ref: '#/components/responses/Bad' });
	expect(JSON.stringify(doc)).not.toContain('x-nxgt');
});

for (const [label, other] of [
	['another shared response', 'E2'],
	['a plain response', 'P'],
] as const) {
	it(`refuses ${label} at the status of a shared one on a shared route`, async () => {
		const file = await variant(`${HEAD}
@service namespace Merged;
@sharedResponse @error model E { @statusCode code: 400; message: string; }
@sharedResponse @error model E2 { @statusCode code: 400; other: string; }
@error model P { @statusCode code: 400; plain: string; }
@route("/m") @sharedRoute @get op one(): string | E;
@route("/m") @sharedRoute @get op two(): string | ${other};
`);
		const { codes, messages } = await emit(file);
		expect(codes).toEqual(['@softistx/typespec/shared-response-merged']);
		expect(messages[0]).toBe(
			'Operations sharing the route GET /m reply 400 with different responses, one of them a @sharedResponse: @sharedRoute merges them into one reply, which cannot be a component. Give them the same shared response, or none.',
		);
	});
}

it('refuses one URL described two ways by operations that share a route', async () => {
	const file = await variant(`${HEAD}
@service namespace Merged;
@route("/m") @sharedRoute @pathServer("https://a.example.com", "A") @get op one(): string;
@route("/m") @sharedRoute @pathServer("https://a.example.com", "Other") @get op two(): string;
`);
	const { codes } = await emit(file);
	expect(codes).toEqual(['@softistx/typespec/path-server-conflict']);
});

it('accepts the same server with its variables in another order', async () => {
	const file = await variant(`${HEAD}
@service namespace Order;
@route("/q") @pathServer("{a}{b}", "A", { a: string = "1", b: string = "2" }) @get op one(): string;
@route("/q") @pathServer("{a}{b}", "A", { b: string = "2", a: string = "1" }) @post op two(): string;
`);
	const { doc, codes } = await emit(file);
	expect(codes).toEqual([]);
	expect(doc['paths']['/q'].servers).toHaveLength(1);
});

it('refuses two responses of one name that differ, and keeps both inline', async () => {
	const file = await variant(`
import "@typespec/http";
import "@softistx/typespec";
using Http;
using Nxgt;
@service namespace Clash;
@sharedResponse("Failure") @error model A { @statusCode code: 400; a: string; }
@sharedResponse("Failure") @error model B { @statusCode code: 400; b: string; }
@route("/a") @get op a(): A;
@route("/b") @get op b(): B;
`);
	const { codes, messages, doc } = await emit(file);
	expect(codes).toEqual(['@softistx/typespec/shared-component-conflict']);
	expect(messages[0]).toContain('Failure');
	expect(doc['paths']['/b'].get.responses['400'].$ref).toBeUndefined();
});

it('refuses a name OpenAPI does not allow for a component', async () => {
	const file = await variant(`
import "@typespec/http";
import "@softistx/typespec";
using Http;
using Nxgt;
@service namespace Bad;
@sharedResponse("not ok") @error model A { @statusCode code: 400; }
@route("/a") @get op a(): A;
`);
	expect((await emit(file)).codes).toContain(
		'@softistx/typespec/invalid-component-name',
	);
});

it('refuses to be emitted by @typespec/openapi3, which would write them inline', async () => {
	const { codes } = await emit(main, '3.1.0', '@typespec/openapi3');
	expect(codes).toContain('@softistx/typespec/shared-needs-nxgt-emitter');
});
