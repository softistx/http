/**
 * The packages a pull request's CI has to type-check and test: those holding a
 * changed file, plus every package that needs one of them (transitively, over
 * dependencies, devDependencies, peers and optional peers) — a dependent is
 * checked against the change.
 *
 *   bun scripts/affected.ts --since=origin/develop            # one dir per line
 *   bun scripts/affected.ts --since=origin/develop --run test # run it, in order
 *   bun scripts/affected.ts --since=origin/develop --github-output
 *
 * Without `--since` every package is listed. A file outside `packages/` that
 * can change any result (the lockfile, root manifest, tsconfigs, Biome,
 * `build.ts`, `.github/`, `scripts/`) selects every package, and so does a path
 * under `packages/` that no package owns.
 *
 * `--run <script>` runs the script in each selected package, a package only
 * once every selected sibling it needs has run it (`waves()` of workspace.ts,
 * the order `bun run build` uses). `--github-output` appends a `packages=` line
 * to `$GITHUB_OUTPUT`: how many packages are selected, so CI verifies the
 * artifacts only when the selection is not empty. No spec here starts a
 * server, so there is no other flag.
 */
import { appendFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { $ } from 'bun';
import { ROOT } from './artifacts/packages';
import { waves } from './workspace';

export interface Node {
	readonly name: string;
	readonly dir: string;
	readonly needs: readonly string[];
}

const FIELDS = [
	'dependencies',
	'devDependencies',
	'peerDependencies',
	'optionalDependencies',
] as const;

/**
 * Paths that belong to no package and change no build, test or type: docs,
 * changesets, licence, notes. Everything else outside `packages/` and
 (the lockfile, root manifest, tsconfigs, Biome, `build.ts`,
 * `bunfig.toml`, `.github/`, `scripts/`) can change any package's result.
 */
const INERT = [
	/^docs\//,
	/^\.changeset\//,
	/^\.claude\//,
	/^[^/]+\.md$/,
	/^LICENSE$/,
	/^\.gitignore$/,
	/^\.nxgt-issues\.json$/,
];

/**
 * The names to run for the files changed. `undefined` means everything: a file
 * outside the packages that can change any of them changed, or one under
 * `packages/` that no workspace package owns.
 */
export function affected(
	nodes: readonly Node[],
	changed: readonly string[],
): Set<string> | undefined {
	const roots = new Set<string>();
	for (const file of changed) {
		const owner = nodes.find((node) =>
			file.startsWith(`${relative(ROOT, node.dir)}/`),
		);
		if (owner !== undefined) roots.add(owner.name);
		else if (file.startsWith('packages/')) {
			return undefined;
		} else if (!INERT.some((pattern) => pattern.test(file))) return undefined;
	}
	let grew = true;
	while (grew) {
		grew = false;
		for (const node of nodes) {
			if (roots.has(node.name)) continue;
			if (node.needs.some((need) => roots.has(need))) {
				roots.add(node.name);
				grew = true;
			}
		}
	}
	return roots;
}

/** The files changed on this branch since it left `ref`. */
export async function changedSince(
	ref: string,
	cwd: string = ROOT,
): Promise<string[]> {
	const run = await $`git diff --name-only --no-renames ${ref}...HEAD`
		.cwd(cwd)
		.quiet();
	return run.stdout.toString().split('\n').filter(Boolean);
}

/** The workspace packages under `packages/`, in a stable order. */
export async function readNodes(): Promise<Node[]> {
	const nodes: Node[] = [];
	for (const rel of [
		...new Bun.Glob('packages/*/package.json').scanSync(ROOT),
	].sort()) {
		const manifest = await Bun.file(join(ROOT, rel)).json();
		const needs = new Set<string>();
		for (const field of FIELDS) {
			for (const name of Object.keys(manifest[field] ?? {})) needs.add(name);
		}
		needs.delete(manifest['name']);
		nodes.push({
			name: manifest['name'],
			dir: join(ROOT, rel.replace(/\/package\.json$/, '')),
			needs: [...needs],
		});
	}
	return nodes;
}

/** Runs `script` in the selected packages, wave by wave; the exit code. */
async function runWaves(
	picked: readonly Node[],
	script: string,
): Promise<number> {
	for (const wave of waves(picked)) {
		const results = await Promise.all(
			wave.map(async (node) => {
				const run = await $`bun run ${script}`.cwd(node.dir).nothrow().quiet();
				const output = `${run.stdout}${run.stderr}`.trim();
				if (output) console.log(output.replace(/^/gm, `${node.name}: `));
				return run.exitCode === 0 ? undefined : node.name;
			}),
		);
		const failed = results.filter((name) => name !== undefined);
		if (failed.length > 0) {
			console.error(`${script} failed in ${failed.join(', ')}`);
			return 1;
		}
	}
	return 0;
}

if (import.meta.main) {
	const args = process.argv.slice(2);
	const since = args.find((arg) => arg.startsWith('--since='));
	const run = args.indexOf('--run');
	const script = run === -1 ? undefined : args[run + 1];
	if (run !== -1 && script === undefined) {
		console.error(
			'Usage: bun scripts/affected.ts [--since=<ref>] --run <script>',
		);
		process.exit(1);
	}
	const nodes = await readNodes();
	let only: Set<string> | undefined;
	if (since !== undefined) {
		const changed = await changedSince(since.slice('--since='.length));
		only = affected(nodes, changed);
		console.error(
			only === undefined
				? `${changed.length} changed file(s), a root file among them: every package.`
				: `${changed.length} changed file(s): ${only.size} package(s) affected.`,
		);
	}
	const picked = nodes.filter(
		(node) => only === undefined || only.has(node.name),
	);
	if (args.includes('--github-output') && process.env['GITHUB_OUTPUT']) {
		appendFileSync(process.env['GITHUB_OUTPUT'], `packages=${picked.length}\n`);
	}
	if (script === undefined) {
		for (const node of picked) console.log(relative(ROOT, node.dir));
	} else if (picked.length === 0) {
		console.log(`${script}: no package affected, nothing to run.`);
	} else {
		process.exit(await runWaves(picked, script));
	}
}
