import { describe, expect, test } from 'bun:test';
import { accessProblems, manifestShapeProblems } from './manifest';

describe('manifestShapeProblems', () => {
	const httpyz = { name: '@softistx/httpyz', version: '0.4.0' };
	const binding = (peerDependencies: Record<string, string>) => ({
		name: '@softistx/openapi-httpyz',
		version: '0.3.0',
		peerDependencies,
	});

	test('accepts a caret range on a sibling that includes it', () => {
		expect(
			manifestShapeProblems([
				httpyz,
				binding({ '@softistx/httpyz': '^0.4.0' }),
			]),
		).toEqual([]);
	});

	test('refuses an exact pin on a sibling: two copies, two ValidationError classes', () => {
		expect(
			manifestShapeProblems([httpyz, binding({ '@softistx/httpyz': '0.4.0' })]),
		).toEqual([expect.stringContaining('pins a sibling exactly')]);
	});

	test('refuses a workspace: left in a field a consumer installs, and not in devDependencies', () => {
		expect(
			manifestShapeProblems([
				{
					name: '@softistx/httpyz',
					dependencies: { a: 'workspace:^' },
					devDependencies: { b: 'workspace:*' },
				},
			]),
		).toEqual([expect.stringContaining('dependencies.a = workspace:^')]);
	});

	test('refuses a package that lists itself', () => {
		expect(
			manifestShapeProblems([
				{ ...httpyz, dependencies: { '@softistx/httpyz': '.' } },
			]),
		).toEqual([expect.stringContaining('lists itself')]);
	});

	test('refuses link: and file: where a consumer installs, and not in devDependencies', () => {
		expect(
			manifestShapeProblems([
				{
					name: '@softistx/httpyz',
					dependencies: { a: 'link:../a' },
					optionalDependencies: { b: 'file:../b' },
					devDependencies: { c: 'link:../c' },
				},
			]),
		).toEqual([
			'@softistx/httpyz: dependencies.a = link:../a',
			'@softistx/httpyz: optionalDependencies.b = file:../b',
		]);
	});
});

describe('accessProblems', () => {
	const ok = {
		registry: 'https://registry.npmjs.org',
		access: 'restricted',
	};

	test('accepts the npmjs, public pair', () => {
		expect(
			accessProblems({ name: '@softistx/httpyz', publishConfig: ok }),
		).toEqual([]);
	});

	test('refuses a package published as public', () => {
		expect(
			accessProblems({
				name: '@softistx/httpyz',
				publishConfig: { ...ok, access: 'public' },
			}),
		).toHaveLength(1);
	});

	test('refuses npm.softistx.com and GitHub Packages', () => {
		for (const registry of [
			'https://npm.softistx.com',
			'https://npm.pkg.github.com',
		]) {
			expect(
				accessProblems({
					name: '@softistx/httpyz',
					publishConfig: { ...ok, registry },
				}),
			).toHaveLength(1);
		}
	});

	test('refuses a package with no publishConfig', () => {
		expect(accessProblems({ name: '@softistx/httpyz' })).toEqual([
			'@softistx/httpyz: publishConfig must be { registry: "https://registry.npmjs.org", access: "restricted" }; every package is private on npmjs',
		]);
	});

	test('refuses a private package', () => {
		expect(
			accessProblems({
				name: '@softistx/httpyz',
				publishConfig: ok,
				private: true,
			}),
		).toHaveLength(1);
	});
});
