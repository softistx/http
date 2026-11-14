#!/usr/bin/env bun
/**
 * Publishes every package whose current version is not on the registry yet,
 * in dependency order, with `bun publish`.
 *
 * This exists instead of `changeset publish` because Changesets shells out to
 * `npm publish`, and Bun is the package manager for this repository: the
 * lockfile is `bun.lock`, `bun pm pack` is what rewrites `workspace:*` into a
 * real version, and `verify:artifacts` reproduces a Bun install specifically.
 * Publishing with a different package manager than the one everything else is
 * verified against is how you ship an artifact nobody tested.
 *
 * `changeset version` still does the versioning and the changelogs — it is
 * pure bookkeeping and touches no registry. Only the publish step is ours.
 *
 * Output format: every published package prints `New tag: <name>@<version>`
 * (what `changesets/action@v1` parsed) and, when `$CHANGESETS_OUTPUT` is set,
 * appends one NDJSON `git-tag` event for `@v2`. Do not drop either without
 * checking the action version in `.github/workflows/release.yml`. The action
 * then pushes that tag, so it has to *exist*. `changeset publish` creates it;
 * announcing one without creating it fails the release after every package is
 * already on the registry, which is the worst place to fail.
 *
 * Every version goes to two registries (owner, 2026-11-14, for 30 days, until
 * every consumer reads npm.softistx.com): the self-hosted registry
 * npm.softistx.com first, with `$NPM_REGISTRY_PUBLISH_TOKEN`, then GitHub
 * Packages, with `$GITHUB_TOKEN`. Each publish gets a temporary bunfig that
 * names the registry and reads its token from the environment, and the
 * package's `publishConfig.registry` is pointed at that registry for the
 * duration of the call and restored after. Nothing is written to `~/.npmrc`
 * and no token is written anywhere. `--dry-run` packs each package for each
 * registry without publishing.
 */

import { appendFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { $ } from 'bun';

/** One NDJSON event `changesets/action@v2` reads from `$CHANGESETS_OUTPUT`. */
export function changesetsGitTagEvent(
	packageName: string,
	tag: string,
): string {
	return `${JSON.stringify({ type: 'git-tag', tag, packageName })}\n`;
}

export async function appendChangesetsOutput(
	outputPath: string,
	packageName: string,
	tag: string,
): Promise<void> {
	await appendFile(outputPath, changesetsGitTagEvent(packageName, tag));
}

const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');

/** A registry a version is published to, and the variable holding its token. */
export type Target = { name: string; registry: string; tokenEnv: string };

/** The primary first: a failure there stops before the GitHub Packages copy. */
export const TARGETS: readonly Target[] = [
	{
		name: 'npm.softistx.com',
		registry: 'https://npm.softistx.com',
		tokenEnv: 'NPM_REGISTRY_PUBLISH_TOKEN',
	},
	{
		name: 'GitHub Packages',
		registry: 'https://npm.pkg.github.com',
		tokenEnv: 'GITHUB_TOKEN',
	},
];

export type Pkg = {
	name: string;
	version: string;
	dir: string;
	deps: Set<string>;
};

export async function readPackages(root: string = ROOT): Promise<Pkg[]> {
	const pkgs: Pkg[] = [];
	for (const rel of [
		...new Bun.Glob('packages/*/package.json').scanSync(root),
	].sort()) {
		const m = await Bun.file(join(root, rel)).json();
		if (m.private) continue;
		const deps = new Set<string>();
		for (const field of ['dependencies', 'peerDependencies']) {
			for (const dep of Object.keys(m[field] ?? {})) {
				if (dep.startsWith('@softistx/')) deps.add(dep);
			}
		}
		pkgs.push({
			name: m.name,
			version: m.version,
			dir: join(root, rel.replace(/\/package\.json$/, '')),
			deps,
		});
	}
	return pkgs;
}

/** Dependencies first, so a consumer is never on the registry before its dependency. */
export function inDependencyOrder(pkgs: Pkg[]): Pkg[] {
	const byName = new Map(pkgs.map((p) => [p.name, p]));
	const done = new Set<string>();
	const order: Pkg[] = [];
	while (order.length < pkgs.length) {
		const ready = pkgs.filter(
			(p) =>
				!done.has(p.name) &&
				[...p.deps].every((d) => !byName.has(d) || done.has(d)),
		);
		if (ready.length === 0) {
			const stuck = pkgs.filter((p) => !done.has(p.name)).map((p) => p.name);
			throw new Error(`dependency cycle between: ${stuck.join(', ')}`);
		}
		for (const p of ready) {
			order.push(p);
			done.add(p.name);
		}
	}
	return order;
}

/**
 * Already on this registry at this exact version? Then there is nothing to do.
 * The packages are private, so this reads the package's document with the
 * target's token and looks the version up. Only a 404 means "never
 * published"; a 401 or 403 is a token problem and throws rather than letting
 * `bun publish` try a version that may exist.
 */
export async function isPublished(
	name: string,
	version: string,
	target: Target = TARGETS[0] as Target,
	fetcher: typeof fetch = fetch,
): Promise<boolean> {
	const token = process.env[target.tokenEnv];
	if (!token) {
		throw new Error(
			`${target.tokenEnv} is unset: it authenticates the ${target.name} reads and publishes`,
		);
	}
	const res = await fetcher(`${target.registry}/${name.replace('/', '%2F')}`, {
		headers: { authorization: `Bearer ${token}` },
	});
	if (res.status === 404) return false;
	if (!res.ok) {
		throw new Error(
			`${name}: ${target.name} answered ${res.status} (a 401 or 403 means the token lacks publish access)`,
		);
	}
	const doc = (await res.json().catch(() => null)) as {
		versions?: Record<string, unknown>;
	} | null;
	return doc?.versions?.[version] !== undefined;
}

/** The bunfig a publish to this target reads: its URL, its token by reference. */
export function bunfigFor(target: Target): string {
	return `[install.scopes]\n"@softistx" = { url = "${target.registry}/", token = "$${target.tokenEnv}" }\n`;
}

/**
 * `bun publish` of one package to one target, with `publishConfig.registry`
 * pointed at it while the call runs. The manifest is restored whatever happens.
 */
async function publishTo(
	pkg: Pkg,
	target: Target,
	dryRun: boolean,
): Promise<{ exitCode: number; output: string }> {
	const manifestPath = join(pkg.dir, 'package.json');
	const original = await readFile(manifestPath, 'utf8');
	const manifest = JSON.parse(original) as {
		publishConfig?: Record<string, unknown>;
	};
	const dir = await mkdtemp(join(tmpdir(), 'publish-'));
	try {
		const config = join(dir, 'bunfig.toml');
		await writeFile(config, bunfigFor(target), { mode: 0o600 });
		manifest.publishConfig = {
			...manifest.publishConfig,
			registry: target.registry,
		};
		await writeFile(manifestPath, `${JSON.stringify(manifest, null, '\t')}\n`);
		const flags = dryRun ? ['--dry-run'] : [];
		const result =
			await $`bun publish --config=${config} --registry=${target.registry} ${flags}`
				.cwd(pkg.dir)
				.quiet()
				.nothrow();
		return {
			exitCode: result.exitCode,
			output: `${result.stdout.toString()}${result.stderr.toString()}`,
		};
	} finally {
		await writeFile(manifestPath, original);
		await rm(dir, { recursive: true, force: true });
	}
}

async function main(): Promise<void> {
	const packages = inDependencyOrder(await readPackages());
	let published = 0;
	let failed = 0;
	const changesetsOutput = process.env.CHANGESETS_OUTPUT;

	const dryRun = process.argv.includes('--dry-run');

	for (const pkg of packages) {
		let sent = false;
		let broke = false;
		for (const target of TARGETS) {
			const label = `${pkg.name}@${pkg.version} on ${target.name}`;
			if (await isPublished(pkg.name, pkg.version, target)) {
				console.log(`  skip      ${label} (already published)`);
				continue;
			}

			const result = await publishTo(pkg, target, dryRun);
			if (result.exitCode === 0) {
				sent = true;
				console.log(`  ${dryRun ? 'dry-run  ' : 'published'} ${label}`);
			} else {
				broke = true;
				console.error(`  FAILED    ${label}`);
				console.error(
					result.output
						.trim()
						.split('\n')
						.map((l) => `            ${l}`)
						.join('\n'),
				);
				// Never copy a version to the second registry when the primary failed.
				break;
			}
		}
		// Deliberate: primary done, GitHub Packages failed, counts as published
		// (tag created, exit 1); a re-run skips the primary and retries the copy.
		if (broke) failed++;
		if (sent && !dryRun) {
			published++;

			// `changesets/action` pushes this tag straight after, so create it
			// here the way `changeset publish` would. `--force` because a re-run
			// after a partial failure must not stop on a tag it already made.
			const tag = `${pkg.name}@${pkg.version}`;
			const tagged = await $`git tag --force ${tag}`
				.cwd(ROOT)
				.quiet()
				.nothrow();
			if (tagged.exitCode !== 0) {
				console.error(`  warning   could not tag ${tag}`);
				console.error(`            ${tagged.stderr.toString().trim()}`);
			}

			// v1 parsed this stdout line; keep it so a leftover runner still
			// creates GitHub releases. v2 reads `$CHANGESETS_OUTPUT` instead.
			console.log(`New tag: ${tag}`);
			if (changesetsOutput) {
				await appendChangesetsOutput(changesetsOutput, pkg.name, tag);
			}
		}
	}

	console.log(
		`\n${published} published, ${failed} failed, ` +
			`${packages.length - published - failed} already up to date.`,
	);

	if (failed > 0) {
		console.error(
			'\nA publish failed. A 401 or 403 means $NPM_REGISTRY_PUBLISH_TOKEN (npm.softistx.com)\n' +
				'or $GITHUB_TOKEN (`packages: write`, GitHub Packages) lacks access. See AGENTS.md.',
		);
		process.exit(1);
	}
}

if (import.meta.main) {
	await main();
}
