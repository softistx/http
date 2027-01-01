# CI

- **CI stays light** (owner, 2026-11-05): a pull request runs ONE job, `CI`
  (`ci.yml`): Biome, build (every package, a few seconds), the selection,
  type checking, tests and `verify:artifacts`, then the changeset check. The
  selection is `scripts/affected.ts --since=origin/<base>` (spec beside it,
  base passed through `env`, never `${{ }}` inside a `run`; same design as
  nxgt-data's and nxgt-janus#387, without servers or examples, which this
  repository has none of): the packages holding a changed file, plus every
  package that needs one of them, transitively. A file outside `packages/`
  that can change any result (`bun.lock`, root manifests, tsconfigs,
  `biome.json`, `build.ts`, `.github/`, `scripts/`), or a path
  under `packages/` no package owns, selects every package; docs, changesets
  and root notes select none. Type checking and tests run the selected
  packages only, in the order `waves()` gives, then `bun test ./scripts/`.
  `verify:artifacts` runs in the job whenever a package is selected, and again
  before every publish (`changeset:publish`). The job's name stays `CI`
  (branch protection). No `push` trigger: CI runs on pull requests only.
  Measured on the laptop (2026-11-05, load 5): Biome 0.1 s, build 3 s,
  typecheck 18 s, every package's tests about 19 s one after the other,
  `verify:artifacts` 24 s: about a minute for the worst case. (On macOS
  `@softistx/openapi-codegen`'s "prints each warning on stderr" spec fails
  because `/tmp` is a symlink there; it passes on Linux, which CI is.)
  **`nightly.yml`** (07:23 UTC on `develop`, plus `workflow_dispatch`) takes
  what the pull request no longer runs: `Full` (every package's tests,
  `verify:artifacts`) and `Newest peers`. It has `permissions: contents:
  read`, and an `Alert` job that opens or updates one "Nightly run failed"
  issue on a scheduled red run and closes it on the next green one. **`Full`
  is the job that warms develop's Bun cache for the pull requests** (nothing
  runs on a push to `develop`, and a cache a pull request writes is scoped to
  its own `refs/pull/<N>/merge`; the key is `bun.lock`'s hash,
  `.github/actions/setup`). It is the only job that saves, and it runs no peer
  matrix, so a red `Newest peers` never keeps the cache from being saved.
  `Newest peers` installs outside the lock, so it only restores
  (`save-cache: 'false'`). A red nightly run is read, not required. A
  lock-bump or peer-range change that needs the matrix before its merge runs
  it on the branch: `gh workflow run nightly.yml --ref <branch>`.
- **Build before typecheck and tests.** `exports` points at `dist/`, so on a
  clean checkout `@softistx/httpyz` resolves to nothing for the binding. CI builds
  first. `bun run build`, `typecheck` and `test` run the packages through
  `scripts/workspace.ts`, alxia's, which starts a package only once every
  sibling it names in any dependency field has finished, and the ones of
  one wave in parallel: `bun run --filter` started dependents beside their
  dependencies on a clean checkout in alxia. Five waves here: `@softistx/httpyz`
  and the generator, then `@softistx/openapi-hono`, then `@softistx/openapi-httpyz`
  and `@softistx/typespec`, then `@softistx/datasource-rest`, `@softistx/httpyz-query`
  and `@softistx/openapi-msw`, then `@softistx/openapi-nuxt`.
- **The nightly "Newest peers" job tests the newest end of every peer range**, as
  of the day it runs. It comes from alxia, not from a defect here. The pull
  request job runs the lockfile: whatever each package's devDependency range, a
  caret here, resolved to at the last install, which grows older with the
  lockfile. No job tests the lower bound of a peer range — `msw` 2.0.0,
  `nuxt` 4.0.0, `hono` 4.0.0 for `@softistx/openapi-nuxt`, TanStack Query
  5.90.0, `vue` 3.5.0 — so that floor is a claim, not a measurement.
  `scripts/newest-peers.ts`, after alxia's and nxgt-data's, rewrites every manifest that installs a
  peer to the newest end of the range: the last alternative of an `a || b`
  range, as in alxia, or else the range itself — `hono` `^4.13.4`, `msw`
  `^2.0.0`, `nuxt` `^4.0.0`, `zod` `^4.5.4`, `typescript` `^7.0.0` (the
  last of `^6.0.3 || ^7.0.0`) and the rest. The job then deletes `bun.lock`, whose versions satisfy those
  ranges, installs, and builds, typechecks, tests and verifies the
  artifacts. Every manifest gets the same range: the packages'
  `devDependencies` and `dependencies`, and the root's `devDependencies` and
  `overrides`. One range is one version in the tree, and two zods would be
  two schemas no `instanceof` survives. A peer that nobody installs fails
  the script, and so do two packages that disagree on a range — except two
  carets of one major, which end at the same version: `@softistx/openapi-hono`
  peers on `hono` `^4.13.4` and `@softistx/openapi-nuxt` on `^4.0.0`, and both
  get `^4.13.4`, the narrower, which both accept. The job is informational,
  as alxia's and nxgt-data's are: an upstream release can turn it red with
  no change here, so read it, and do not make it a required check. Run by
  hand on 2026-10-02, it resolved hono 4.13.12, msw 2.15.0, nuxt 4.5.2,
  vue 3.5.43, zod 4.6.5, TanStack Query 5.104.1, TypeSpec 1.16.0, Redocly
  2.57.0 and TypeScript 6.0.3, and passed. Run by hand again on 2026-10-04,
  once the `typescript` peer took 7 in, it resolved TypeScript 7.0.2 and
  passed build, typecheck, tests and `verify:artifacts`, the generator's
  `shared-components` symlink spec aside, which fails wherever the temporary
  directory sits behind a symlink, as macOS's `/var/folders` does, on
  `develop` too. TypeScript 7 ships no
  JS compiler API, so the two specs that ask the language service for
  completions, `openapi-hono/src/completions.spec.ts` and
  `openapi-msw/src/mock/completions.spec.ts`, import TypeScript 6 by an
  alias devDependency, `typescript-6` (`npm:typescript@~6.0.3`), which the
  script leaves alone: `tsc` stays the peer's.
- **CI lints with the Biome `bun.lock` resolved**: `bunx biome ci`, the
  version `bun run check` runs locally, and the one `biome.json`'s `$schema`
  names. Not `biomejs/setup-biome` with `latest`, which linted
  CI with a newer Biome than anyone ran locally. Raising Biome is a lock bump
  that moves the `$schema` with it: 2.5.15 today, as alxia's and nxgt-data's.
  `biome.json` is alxia's too. Beyond the recommended rules it turns
  `noConfusingVoidType` off — `@softistx/httpyz-query`'s `OperationVariables`
  and `mutationFn` take `void`, not `undefined`, so `mutate()` can be called
  with nothing, and `@softistx/openapi-msw`'s `MockResult` is
  `MockResponse | undefined | void` — `useLiteralKeys` off, since it would
  turn the bracket reads `noPropertyAccessFromIndexSignature` asks for back
  into dots, and `noBannedTypes` up to an error; the `{}` that mean "adds no
  field", in `@softistx/openapi-msw`'s `mock/types.ts` and as the default `Env`
  of `@softistx/openapi-nuxt`'s `createHonoApp`, carry their own `biome-ignore`.
- **Every job has a `timeout-minutes`**, sized well above the slowest run
  measured: 15 for CI (the worst case, every package, is about a minute on the
  laptop; the CPU-capped vps runner can take 2.5 times that, plus the install),
  20 for the nightly jobs and for `release.yml` (which installs and opens the
  Version PR, nothing else), 60 for `publish.yml` (the last real release took
  1 h 52 min, and the first tag after the CI freeze carries a backlog of
  unpublished versions; a publish killed half-way is worse than one waited on,
  so the limit only has to stop a run that has hung), 10 for its
  `close-issues` job, 5 for the weekly `nxgt versions` job, as nxgt-janus's.
  Past it a run is hung, and the six-hour default holds the runner for
  nothing. `ci.yml` has a `concurrency` group: a pull request's new push
  cancels its run in progress. `release.yml` keeps its own group and
  `publish.yml` one per commit sha, neither of which cancels a run under way.
