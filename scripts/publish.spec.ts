import { afterAll, describe, expect, test } from 'bun:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	appendChangesetsOutput,
	bunfigFor,
	changesetsGitTagEvent,
	isPublished,
	TARGETS,
	type Target,
} from './publish';

describe('changesets/action@v2 output', () => {
	const dirs: string[] = [];
	afterAll(() =>
		Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true }))),
	);

	test('emits one NDJSON git-tag event per line', () => {
		const line = changesetsGitTagEvent('@nxgt/shared', '@nxgt/shared@1.2.3');
		expect(line.endsWith('\n')).toBe(true);
		expect(JSON.parse(line)).toEqual({
			type: 'git-tag',
			tag: '@nxgt/shared@1.2.3',
			packageName: '@nxgt/shared',
		});
	});

	test('appends events so a second publish does not clobber the first', async () => {
		const dir = await mkdtemp(join(tmpdir(), 'changesets-output-'));
		dirs.push(dir);
		const path = join(dir, 'output.ndjson');
		await appendChangesetsOutput(path, '@nxgt/i18n', '@nxgt/i18n@1.0.3');
		await appendChangesetsOutput(path, '@nxgt/shared', '@nxgt/shared@1.0.4');
		const raw = await readFile(path, 'utf8');
		const events = raw
			.trim()
			.split('\n')
			.map((line) => JSON.parse(line));
		expect(events).toEqual([
			{
				type: 'git-tag',
				tag: '@nxgt/i18n@1.0.3',
				packageName: '@nxgt/i18n',
			},
			{
				type: 'git-tag',
				tag: '@nxgt/shared@1.0.4',
				packageName: '@nxgt/shared',
			},
		]);
	});
});

describe('isPublished', () => {
	const answer = (status: number, body: unknown = {}) =>
		(async () =>
			new Response(JSON.stringify(body), {
				status,
			})) as unknown as typeof fetch;

	const primary = TARGETS[0] as Target;

	async function withToken<T>(
		token: string | undefined,
		run: () => Promise<T>,
	): Promise<T> {
		const before = process.env[primary.tokenEnv];
		if (token === undefined) delete process.env[primary.tokenEnv];
		else process.env[primary.tokenEnv] = token;
		try {
			return await run();
		} finally {
			if (before === undefined) delete process.env[primary.tokenEnv];
			else process.env[primary.tokenEnv] = before;
		}
	}

	test('fails fast when the target token is unset', async () => {
		await expect(
			withToken(undefined, () =>
				isPublished('@softistx/httpyz', '1.0.0', primary, answer(200)),
			),
		).rejects.toThrow('NPM_REGISTRY_PUBLISH_TOKEN is unset');
	});

	test('a 404 means never published', async () => {
		expect(
			await withToken('t', () =>
				isPublished('@softistx/httpyz', '1.0.0', primary, answer(404)),
			),
		).toBe(false);
	});

	test('a 401 or 403 throws instead of answering no', async () => {
		for (const status of [401, 403]) {
			await expect(
				withToken('t', () =>
					isPublished('@softistx/httpyz', '1.0.0', primary, answer(status)),
				),
			).rejects.toThrow(String(status));
		}
	});

	test('a 200 looks the version up', async () => {
		const doc = { versions: { '1.0.0': {} } };
		const ask = (v: string) =>
			withToken('t', () =>
				isPublished('@softistx/httpyz', v, primary, answer(200, doc)),
			);
		expect(await ask('1.0.0')).toBe(true);
		expect(await ask('1.0.1')).toBe(false);
	});
});

describe('targets', () => {
	test('npm.softistx.com comes first, then GitHub Packages, each with its own token', () => {
		expect(TARGETS.map((t) => [t.registry, t.tokenEnv])).toEqual([
			['https://npm.softistx.com', 'NPM_REGISTRY_PUBLISH_TOKEN'],
			['https://npm.pkg.github.com', 'GITHUB_TOKEN'],
		]);
	});

	test('the bunfig names the registry and references the token without holding it', () => {
		expect(bunfigFor(TARGETS[1] as Target)).toBe(
			'[install.scopes]\n"@softistx" = { url = "https://npm.pkg.github.com/", token = "$GITHUB_TOKEN" }\n',
		);
	});
});
