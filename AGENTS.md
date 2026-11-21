# AGENTS.md

Instructions for any coding agent working in `nxgt-http`.

## What this repository is

The `@softistx/*` packages for HTTP APIs, public on npmjs, published only through `publish.yml`.
They were `@nxgt/*` on public npm until 2026-11-04, when the owner approved the
move; the old `@nxgt/*` versions on npm are deprecated and get no new release:

| package | what it is |
| --- | --- |
| `@softistx/httpyz` | a typed HTTP client over the standard `fetch`, standalone: typed paths, replies checked with any Standard Schema, middleware, auth, retries |
| `@softistx/openapi-codegen` | the generator: an OpenAPI 3.1/3.2 spec in, TypeScript types and Zod 4 schemas out, from one intermediate representation |
| `@softistx/openapi-hono` | the runtime the generated `hono.ts` binds to its spec: typed Hono routes that validate, then call the handler |
| `@softistx/openapi-httpyz` | the binding of the generated operations onto `@softistx/httpyz` |
| `@softistx/httpyz-query` | TanStack Query options for the calls of an `@softistx/httpyz` client |
| `@softistx/datasource-rest` | a REST service called from a GraphQL resolver through the bound client: token forwarding, a shared cache, its own `DataSourceError` |
| `@softistx/openapi-msw` | MSW handlers for the generated operations: the request read and refused as the server does, replies typed and checked against the spec |
| `@softistx/openapi-nuxt` | a Nuxt module: the Hono app served by Nitro under a prefix, and `useApi()`, the bound client, which calls it in process during SSR |
| `@softistx/typespec` | a TypeSpec library of nxgt's HTTP conventions, which a spec is written with before it is compiled to OpenAPI 3.1 or 3.2 and generated |

They were extracted from `softistx/nxgt-core` on 2026-09-13 with their
history (`git filter-repo`). Before that, the client was `@nxgt/openapi-client`
and then `@nxgt/http-client`, and the Hono runtime was the
`@softistx/openapi-codegen/hono` subpath. Codegen 0.1.0, with that subpath, was
published from nxgt-core; everything after it comes from here.
`@softistx/datasource-rest` followed on 2026-09-14, after its 1.0.3, with its
history: it is an integration of the generated operations, so it lives with
them.

The client is **standalone first**: everything it does works without a spec
or generated code. OpenAPI is one integration, in its own package. A feature
lands in `@softistx/httpyz` first, and in the binding second.

## Layering

```
httpyz            openapi-codegen
  │                 └─ openapi-hono          (dev: generates its fixtures)
  ├─ openapi-httpyz ◄── openapi-codegen, openapi-hono   (dev: its fixtures)
  │    ├─ datasource-rest ◄── openapi-codegen (dev: its fixtures)
  │    ├─ openapi-msw     ◄── openapi-codegen (dev: its fixtures)
  │    └─ openapi-nuxt    ◄── httpyz-query (optional peer), openapi-codegen, openapi-hono (dev: its fixture app)
  └─ httpyz-query   ◄── openapi-httpyz (optional peer), openapi-codegen (dev: its fixtures)

typespec            ◄── openapi-codegen, openapi-hono (dev: compiles, generates and serves its fixtures)
```

This is a Bun workspace, as nxgt-core is: **a package that uses a sibling
declares it, by `workspace:^`**, and imports it by its published name, which
resolves through `node_modules` to the sibling's `dist/`. `bun run --filter`
builds in that dependency order. There is no tsconfig `paths` to a sibling and
no relative import into one.

- `@softistx/openapi-httpyz` has `@softistx/httpyz` as a peer, and as a
  devDependency to build against. The generator and the Hono runtime are
  devDependencies: its specs serve the fixture they generate.
- `@softistx/httpyz-query` has `@softistx/httpyz` and `@tanstack/query-core` as
  peers. It imports nothing of TanStack's at runtime, only its types, so any
  adapter takes what it returns; its specs run query-core's own `QueryClient`.
  Its `./openapi` subpath imports `@softistx/openapi-httpyz`'s types only, an
  optional peer; the generator is a devDependency, for its fixtures.
- `@softistx/datasource-rest` has `@softistx/httpyz` and `@softistx/openapi-httpyz` as
  peers, and as devDependencies to build against; the generator is a
  devDependency, for its fixtures. It depends on no exception package: its
  `DataSourceError` is its own, as each package here keeps its errors.
- `@softistx/openapi-msw` has `@softistx/httpyz`, `@softistx/openapi-httpyz` and `msw`
  as peers, and as devDependencies to build against. It reads the
  `operations` table through openapi-httpyz's types and checks with httpyz's
  `check`; it does not depend on `@softistx/openapi-hono`, which would pull in
  Hono. The generator is a devDependency, for its fixtures.
- `@softistx/openapi-nuxt` has `@softistx/httpyz`, `@softistx/openapi-httpyz` and `nuxt`
  as peers: the client it writes into the app imports them. `hono` is an
  optional peer, for its `./hono` subpath. `@softistx/httpyz-query`,
  `@tanstack/vue-query` and `vue` are optional peers too, for its `./query`
  subpath: the module imports it only with `query` set. `@nuxt/kit`, `@nuxt/schema` and
  `h3`, for the event's type, are its only dependencies. It does not depend on
  `@softistx/openapi-hono`: it serves any app with a `fetch(request)`. The
  generator, openapi-hono and Nuxt are devDependencies, for `test/app`, a
  Nuxt app its specs build with `nuxi` under Node, serve and call over HTTP.
  That is why CI sets up Node 24 beside Bun. Its `typecheck` runs
  `nuxi prepare`, then checks the app's `.ts` with the app's own tsconfig.
- `@softistx/typespec` has `@typespec/compiler`, `@typespec/http` and
  `@typespec/openapi` as peers:
  its conventions are `.tsp` files under `lib/`, reached through `tspMain` and
  the `typespec` export condition. `lib/main.tsp` imports `../dist/index.js`,
  the build of `src/`: the library's `$lib` and its decorators, which the
  compiler loads only through that import. So a fixture compiles only once the
  package is built, as CI does. The generator, `@softistx/openapi-hono` and
  `@softistx/zod` (from outside the repository: `src/scalars.spec.ts` runs the
  numeric scalars through the schemas the generated code imports)
  are devDependencies: `test/generate.ts` compiles each fixture's `.tsp`,
  generates it, and its specs serve it. A fixture imports the package by its
  own name, `import "@softistx/typespec"`, as an app does; TypeSpec resolves the
  self-reference through the package's `exports`. Each fixture compiles to
  OpenAPI 3.1 and 3.2 alike, `<case>/3.1.0/openapi.yaml` and
  `<case>/3.2.0/openapi.yaml`, generated and served both ways; both are
  committed, and a spec fails when it is not what the `.tsp`
  compiles to (`bun run fixtures:typespec` accepts a change), as the
  generator's own `typespec` fixture does. A decorator is exported only
  through `$decorators`, under `Nxgt`: a top-level `$name` export declares it
  a second time in the global namespace, and every use becomes
  `ambiguous-symbol`. `$lib` is in `src/lib.ts`, each feature's JS in its
  own file (`$onValidate` runs each check: operation ids, one reply per
  status), and `src/index.ts` only exports them. `@operationIds` sets its
  ids in `$onValidate`, after every decorator, so an operation's own
  `@operationId` wins whatever the order; on a template, TypeSpec runs it on
  each instance, never emitted, so the ids go to the interfaces extending
  it. A program the library must accept or refuse, without a fixture of its
  own, is a `.tsp` under `test/programs/`, compiled without emitting by its
  spec. `lib/scalars/<category>/<kebab-name>.tsp` holds one scalar per file,
  each category imported by `lib/scalars/<category>.tsp`. `test/scalars/` is
  the registry that `src/scalars.spec.ts` holds them to (names, files,
  imports, emitted component, samples served through `@softistx/openapi-hono`). A
  scalar added to `@nxgt/graphql-scalars` goes into `GRAPHQL_SCALARS`, then its
  category. `templates/` is the `tsp init` template, shipped in the tarball:
  `src/template.spec.ts` fills in its placeholders into the gitignored
  `test/scaffolded/` and compiles it with the linter. Never run `tsp init`
  inside the repository: it writes `package.json`, `main.tsp` and the rest
  into the current directory, over the package's own; try it from a scratch
  directory.
- `@softistx/openapi-hono` has the generator as a devDependency, for its
  fixtures. The one `paths` entry left is its own name, so that the
  generated `hono.ts` in its fixtures runs the engine the specs import from
  `src`, not a build of it.
- `@softistx/openapi-codegen` depends on no sibling. `@softistx/zod`, from outside the repository, is its optional peer (`^0.3.0`)
  and a devDependency (`^0.3.1`): the code generated with `scalars: 'exact'` imports it,
  the generator never does. `src/ir/schema/nxgt-scalars.ts` hardcodes the scalar-name to export table
  (the IR reads it for the `unknown_scalar` warning, so the table sits below
  the emitter that prints it, `src/emit/nxgt-zod.ts`), and `nxgt-scalars.spec.ts`
  holds it to `@softistx/zod`'s `scalarSchemas`. Its fixtures' `hono.ts` is
  excluded from its typecheck, and `@softistx/openapi-hono` type-checks and runs
  the same files against itself. `typecheck:generated` checks them all, the
  conformance ones included, against the runtime's built declarations; `hono`
  is a devDependency of the generator for that. It does not depend on alxia
  either, though its `alxia` option writes `alxia.ts` for an alxia app: the
  fixtures' `alxia.ts`, which import `eventStream` from `@softistx/alxia` for a
  reply of server-sent events, are checked against `test/alxia/core.ts`, a
  stand-in of alxia's types, through a `paths` entry in the generator's
  `tsconfig.json` and in `tsconfig.generated.json`.

**There are no cycles and there must not be one**, devDependencies included.
A published package cannot depend on a package that depends back on it: the
version bump has no fixed point, and changesets cannot order the release. A
test that needs the other end, as the generator's `dates` routes did, moves to
the package that sits above.

## The build

Every package is built by the root `build.ts`, as `bun run ../../build.ts`:

- **JavaScript**, from `Bun.build` with `packages: 'external'`. A library must
  never bundle its dependencies: `@softistx/openapi-httpyz` bundling a copy of
  `@softistx/httpyz` would give an app two `ValidationError` classes.
- **Declarations**, from `tsc --emitDeclarationOnly` against
  `tsconfig.build.json`, which excludes `*.spec.ts`.

Entry points are declared under `nxgt.entrypoints`, and each one needs a
matching key in `exports`.

Rules carried over from nxgt-core, each learned from a shipped defect:

- **`export * from '<external package>'` only in an entry point.** Below one,
  Bun emits a re-export of an undeclared variable, and the built file throws
  at import while `bun run build` exits 0.
- **A build that exits 0 is not evidence the artifact loads.**
  `bun run verify:artifacts` packs every package, installs the tarballs as a
  consumer does, imports every subpath in `exports`, runs every bin with
  `--help`, and rejects a manifest that would break an install. That means a
  `link:`, `file:` or unresolved `workspace:` in a field a consumer resolves, a
  **required** peer on no registry, a sibling range other than **exactly** the one its `workspace:` spec produces beside the sibling's version in the workspace (`workspace:^` → `^<version>`, `workspace:~` → `~<version>`, `workspace:*` → `<version>`), an exact pin on a sibling, or a package that is not MIT or ships
  no `LICENSE`. It fails a `files` entry the tarball holds nothing under,
  with `<package>: files lists <entry>, which the tarball does not hold — build it
  first, or drop it from files` —
  npm skips such an entry without a word. It also fails a tarball that ships
  test code — a `*.spec.*`,
  a `*.test.*`, a snapshot, or a `<subject>.fixtures.*` — with
  `<package>: the tarball ships test code: <path>`. A plain `fixtures.*`
  passes: the dotted prefix is what marks the fixtures specs share. Each
  `tsconfig.build.json` excludes only `test/` and `**/*.spec.ts`; the only
  other kind under a `src/` is openapi-codegen's `__snapshots__/*.snap`,
  which `tsc` does not emit and `files` does not list, so no tarball holds
  any today. This check is what holds that. It refuses a package whose
  `publishConfig` is not exactly `{ "registry": "https://registry.npmjs.org",
  "access": "public" }` (`<package>: publishConfig must be …`):
  `scripts/publish.ts` runs `bun publish`, which never reads the changeset
  config's `access`. And once the tarballs are installed, it reads
  every built import, the `.js` through Bun's own scanner and the `.d.ts`
  through `declarations.ts`, since a declaration file's imports are
  type-only and Bun's scanner drops those. It fails one that names a package
  the manifest does not declare in `dependencies`, `peerDependencies` or
  `optionalDependencies` (`<package>: dist/<file> imports "<specifier>"`):
  the install holds every sibling side by side, so an import of a sibling a
  package lists only as a devDependency, as every binding here lists the
  generator for its fixtures, loads there and fails for a consumer who
  installs that package alone. Only literal specifiers are read, and a
  bin's `#!` line is skipped first: Bun's scanner refuses it as a syntax
  error, measured on bun 1.4.2 with the generator's `dist/cli.js`.
  `changeset:publish` runs it, so a release cannot skip it.
  `scripts/verify-artifacts.ts` only runs the stages in order and stops at
  the first that fails; each lives in `scripts/artifacts/`, one module per
  responsibility, with a spec beside each pure one: `packages.ts` reads the
  workspace, `tarball.ts` a tarball's entries, `manifest.ts` its dependency
  fields, `siblings.ts` its sibling ranges against the workspace's `workspace:` specs, `registry.ts` asks npm, then `stale.ts`, `install.ts`, `load.ts`, `dts-imports.ts` (the `.js` build.ts gives declarations), `nodenext.ts` (a consumer under nodenext),
  `classes.ts`, `imports.ts`, which `declarations.ts` serves, and `types.ts`, which `resolve-types.ts` serves. A built
  file the scanner refuses fails with `<package>: <file> could not be
  scanned: <message>`, not a stack trace. The split follows nxgt-janus's copy module for module,
  so a check added to one copy is a check to port to the others; the table
  under *Kept twice* says what this copy has and lacks.
  It packs `dist/` and does not build, so it refuses to start on a package
  with no `dist/` or a `src/` newer than it: `<package>: no dist/`, then
  "Run `bun run build` first". Until 2026-09-27 the missing-`dist/` case
  crashed on a raw `ENOENT` instead, because on Bun 1.4.2
  `Bun.Glob().scan` throws on a missing `cwd`; `stale.spec.ts` now holds it.
- **A declaration import's types reach the consumer.** Then it reads each `.d.ts` import's types (`types.ts`, with `resolve-types.ts`): every package a built declaration file names must resolve types for a consumer, either its own or an `@types` package (`@scope/x` → `@types/scope__x`) in `dependencies`, `peerDependencies` or `optionalDependencies`, found in the install by Node's lookup (`<package>: dist/<file> imports "<specifier>", which ships no types, and @types/<name> is not declared`). Its own types are read for the import's subpath, close to how tsc under `bundler`, Bun's resolution, reads them, not by tsc itself: with `exports`, only that subpath's entry counts (the exact key, then the longest `*` pattern, the longer key at a tie), and in it only the conditions tsc matches there (`import`, `types`, `types@…` and `default`, in order, stopping at a `null`), never `node`, which only `node16` adds, nor `require` or `browser`. A target passes as a declaration file or TypeScript source that is there, or with a declaration file beside it (`.d.mts` beside `.mjs`). yargs 18 types `./browser` alone, so `yargs` itself fails. Without `exports`, `types`, `typings`, `main` or an `index.d.ts`, an extensionless path read as `<path>.d.ts` or `<path>/index.d.ts`; a `typesVersions` there counts as typed unresolved, since its ranges match the consumer's TypeScript. An `@types` left in `devDependencies` passes everything else, since the workspace installs it, and gives a consumer TS7016, or a silent `any` under `skipLibCheck`: nxgt-core's `@nxgt/shared` shipped that with `nodemailer` (softistx/nxgt-core#194). The runtime's own (`bun`, `bun:*`, Node's built-ins, `/// <reference types="node" />`) is exempt: every package here targets Bun and lists `@types/bun` as a devDependency only, as in all five repositories, so the consumer's own `@types/bun` or `@types/node` supplies them, and an `@types/node` dependency would pin one on every consumer. A package the install does not hold (an optional peer on no registry) is printed as `skip`, not failed. Like `imports.ts`, it reads `.d.ts` files only, not a `.d.mts` or `.d.cts` a build emits.
- **A type a consumer's declaration must name is exported.** The last stage
  of `verify:artifacts`, `scripts/artifacts/emit.ts`, emits the declarations
  of each package's `test/declarations/*.ts` against the install, under a
  consumer's strict settings with this repository's `@types/bun`. A
  function there whose inferred return type holds a type the entry does not
  export fails with TS2883 ("cannot be named without a reference to …"),
  and nowhere else: inside the workspace a package resolves to its own
  folder through a symlink, so tsc names the type by a relative path, even
  with the declaration build on. Learned in alxia (softistx/alxia#87), not
  nxgt-core. `httpyz`'s fixture covers the client, a group, declared
  replies, `unwrap`, `ok`, `cache`, `events` and `lines`; a builder that
  adds a type to what an app exports gets a case there. The folder is
  typechecked with its package and never built or shipped. Left to Bun, the
  probe would install the newest `typescript` the peers allow, 7 in both CI
  jobs; `workspaceTypeScript` in `scripts/artifacts/install.ts` installs the
  root `devDependencies` range instead, so the emit runs tsc 6 in the main job
  and tsc 7 in "Newest peers", which rewrites that range. This is
  nxgt-core's change (its a887fe9), and `install.ts` with `install.spec.ts` is
  now a copy beside it.
- **A declaration names its siblings with an extension.** Sources import
  without one, and tsc copies that into `dist/*.d.ts` (`from './client/types'`).
  Under a consumer's `moduleResolution: nodenext` (or `node16`) such an import
  does not resolve, so every type behind it is `any`, and `skipLibCheck: true`
  hides it (softistx/nxgt-http#132). `build.ts` therefore gives every relative
  import of an emitted `.d.ts` its `.js` (or `/index.js`) through
  `scripts/artifacts/dts-imports.ts`, then fails the build on any it left,
  read with `declarationSpecifiers`. The JavaScript needs nothing: it is
  bundled, and imports its chunks with their extension. Two checks in
  `verify:artifacts` hold it: `emit.ts` emits each declaration fixture under
  `bundler` and under `nodenext`, and the last stage, `nodenext.ts`, compiles
  a consumer under `module: nodenext` with `skipLibCheck: false` that imports
  every subpath of every package from the install, and for `@softistx/httpyz`
  expects an unknown `createHttpClient` option to be an error (an `any` would
  make the `@ts-expect-error` unused). Only errors in `node_modules/@nxgt/`
  and in the fixture count: a dependency's own declarations are not ours.
  `build.ts`'s rewrite, `dts-imports.ts` and its spec, and `emit.ts`'s
  second pass are nxgt-data's (softistx/nxgt-data, from nxgt-graphql#53 and
  nxgt-zod#6), copied as they are; `nodenext.ts` is this repository's own and
  can be proposed to the others. Hand-written `.d.ts` files are copied
  untouched, so none may import a sibling without its extension.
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
- **An asset ships only if it is outside `dist`.** The codegen docs are in
  `files` for that reason.

## TypeScript

`tsconfig.base.json` is alxia's: the owner chose one skeleton for alxia,
nxgt-http and nxgt-data on 2026-10-02, the strictest of the three. It is
strict past `strict` — `exactOptionalPropertyTypes`,
`noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature`,
`noImplicitAny`, `noImplicitOverride`, `noImplicitReturns`,
`noUnusedLocals`, `noUnusedParameters`, `useDefineForClassFields` — and has
no `allowJs`, no decorators and no `strictPropertyInitialization: false`:
nothing here is JavaScript or uses a decorator. An application's own
tsconfig may hold any of these, so the published declarations must compile
under all of them; a package's `tsconfig.json` turns no check on or off.
`tsconfig.generated.json` held most of them already, for the generated code;
now the packages' own source holds them too.

- **A key off an index signature is read with brackets**: `raw['operationId']`,
  `document['paths']`, `group['cancel']`. That is what
  `noPropertyAccessFromIndexSignature` asks for, and why Biome's
  `useLiteralKeys` is off. The built JavaScript keeps the brackets, which
  read the same key.
- **An option a caller is likely to hold as a maybe-missing value, and whose
  `undefined` the package treats as left out, is typed `?: T | undefined`**,
  so a caller under `exactOptionalPropertyTypes` can pass it as it is. So far:
  `@softistx/httpyz`'s `fetch`, the generator's `lint` and `loadDocument`'s
  `fs`, and `@softistx/datasource-rest`'s `Paginated` `data` and `metadata`. A field the package itself writes as
  `undefined` is typed so too, since it is there: the IR's `title`,
  `apiVersion`, `summary`, `description`, `body`, a media's `schema` and a
  parameter's `deprecated`, `Resolved`'s `summary` and `description`, and
  `PageInfo`'s `startCursor` and `endCursor`,
  which `relayPaginate` writes for a page without `metadata`. The other
  options are still `?: T`, stricter than the run time; widen one when it is
  met. A third party's options, the web's `Request` and `Response` or
  Redocly's `loadConfig`, are given only the keys that have a value
  (`@softistx/openapi-msw`'s `initOf`, `configPath === undefined ? {} : { configPath }`):
  an absent key and an `undefined` one are the same to them, but not to the
  types. A `Request`'s `signal` is the exception: `null` means none, and is
  what `@softistx/httpyz` passes when a call has none, so that a client-level
  `init` never carries one in.
- **A Hono middleware that returns a response on one path returns on the
  others too**: `await next(); return undefined;`, as `noImplicitReturns`
  asks, in `@softistx/openapi-hono`'s validation middleware and its specs.
- **`useDefineForClassFields` is an emit setting, not a check**: `Bun.build`
  reads it, so a class field is defined as JavaScript defines it, an own
  property from construction, in declaration order. Every error class here
  sets each of its fields in its constructor, unconditionally, so their
  values are what they were. A field a constructor sets only sometimes
  would be written `declare`, or it would be there as `undefined` when it
  was not given; there is none today.
- `scripts/tsconfig.json` relaxes two, as alxia's does:
  `noPropertyAccessFromIndexSignature` and `exactOptionalPropertyTypes`. The
  repository scripts read manifests and the environment, whose keys are
  open, and alxia and nxgt-data copy them from here as they are.
- `@softistx/openapi-nuxt`'s `test/app` is checked against the tsconfigs
  `nuxi prepare` writes, not this one: they are Nuxt's.
- **The checker is `tsc`, not Bun's `bun check`.** Bun 1.4.3 ships a type
  checker, `bun check` (there is no `bun tsc`: that runs `node_modules`'
  `tsc`). Measured on Bun 1.4.3 against `tsc` 6.0.3 on the 13 projects
  `typecheck` covers, from a clean build: the same result everywhere (no
  error, and the same seven errors at the same positions when some were
  planted in `@softistx/httpyz`), and 7 to 70 times faster (`@softistx/openapi-hono`
  9.0 s → 1.0 s, `tsconfig.generated.json` 5.4 s → 0.1 s). It still does
  not replace `tsc`, for three reasons:
  - it embeds its own TypeScript (6.0.3), so the Newest peers job, which
    typechecks against TypeScript 7, the top of `^6.0.3 || ^7.0.0`, would
    check 6.0.3 again;
  - it emits nothing, and the build's declarations come from
    `tsc --emitDeclarationOnly` (The build), as do `verify:artifacts`'
    consumer checks;
  - a `check` script shadows it: `bun check` in this repository, at the root
    or anywhere under it without a `package.json` of its own, runs
    `biome check`. Only a package without a `check` script reaches the
    built-in.
  Revisit when it can follow the installed `typescript`, or when TypeScript
  7 is the floor of the peer range.

## Releasing

Changesets, with independent versions. `bun changeset` describes a change.
Merging to `develop` opens a "Version packages" PR (`release.yml`, which
publishes nothing). **Merging that PR publishes nothing either: a tag does.**

- **A change under `packages/` needs a changeset.** CI runs
  `changeset:status`, except on `changeset-release/develop`.
- **Every package is public on npmjs and nowhere else** (owner, 2026-11-19):
  `publishConfig` is `{ "registry": "https://registry.npmjs.org", "access":
  "public" }`, with the changeset config's `access` `public`. Never
  npm.softistx.com, never GitHub Packages, never two registries (dual
  publishing once gave one version different bytes per registry).
- **`publish.yml` is the one workflow that publishes**, with the org secret
  `NPM_TOKEN` (no `environment:`, no repository secret). From an up-to-date
  `develop`, after merging the Version PR, run `bunx changeset tag`, then
  start one run in any of three ways: push one tag
  (`git push origin <pkg>@<ver>`), `gh release create <tag> --verify-tag`, or
  `gh workflow run publish.yml --ref develop`. One run publishes every
  version npmjs lacks; push the remaining tags one per push, since GitHub
  fires nothing when more than 3 tags are pushed at once. A tag pushed by
  `GITHUB_TOKEN` triggers nothing, and only a commit on develop publishes
  (the run refuses any other). The run builds, runs `verify:artifacts`, then
  `scripts/publish.ts`, and its `close-issues` job closes the issues the
  published versions fixed.
- **`bun publish`, not `changeset publish`.** `scripts/publish.ts` (with
  `scripts/publish/*`) packs each package once into a temp directory, publishes
  that one tarball in dependency order, and skips a version already on npmjs
  (`isPublished`: a 404 means not published, any other failure throws). An
  E409 "previously staged" counts as published. After a publish the tarball's
  sha512 is compared with npmjs's `dist.integrity` (a difference warns). The
  token is read only from `$NPM_TOKEN`, through a throwaway bunfig; nothing
  is written to disk or `~/.npmrc`. `PUBLISH_DRY_RUN=1` adds `--dry-run`.
  It writes `published` and `published-packages` to `$GITHUB_OUTPUT`, and the
  `git-tag` events of `$CHANGESETS_OUTPUT` for a manual run. There is no
  npm token on the laptop: publishing is for CI.

  A transient npmjs failure ("Failed to save packument", a 5xx or 429 status,
  a dropped or refused connection) is retried: 3 attempts in all, waits of
  10 s and 30 s (`scripts/publish/retry.ts`). The registry is asked again
  before each retry and once after the last attempt, so a publish that landed
  counts as published. A 401, 403, 404 or 409 is never retried.
- **No registry configuration is committed**: every `@softistx` and `@nxgt`
  dependency installs from npmjs (no `bunfig.toml`, no `.npmrc`, no install
  token). Apps keep their own `@softistx` route to npm.softistx.com, which
  proxies npmjs, until every app is switched at once.
  A job that installs versions `bun.lock` does not hold passes
  `save-cache: 'false'` to `setup`.
  Workflows run on `${{ fromJSON(vars.CI_RUNNER_LIBS || '"ubuntu-latest"') }}`.
  After a first publish, check each version with
  `npm view <name> version --registry https://registry.npmjs.org`.
- **The release PR needs the repository's switch.** Settings → Actions →
  General → Workflow permissions: *Read and write*, plus *Allow GitHub Actions
  to create and approve pull requests*. The organisation's switch does not
  propagate to the repository. To check it:
  `gh api /repos/softistx/nxgt-http/actions/permissions/workflow`.
- **Siblings are depended on by `workspace:^`, never `workspace:*`.** The star
  publishes an exact pin, and the consumer ends up with two copies.
- **`typescript` is a peer, `^6.0.3 || ^7.0.0`, in every package.** It
  matches alxia's, which an alxia app installs beside the generator; nxgt-core
  and nxgt-data still say `^6.0.3`. Do not change it in one package alone:
  `scripts/newest-peers.ts` fails on two ranges of different majors.
- **Every package is published, public on npmjs** (`publishConfig`
  `{ registry: "https://registry.npmjs.org", access: "public" }`). Never `"private": true` in a manifest,
  not even for a package that is not ready: `changeset:status` and
  `verify:artifacts` already keep a half-finished package from shipping.
- **Every package is MIT**, `"license": "MIT"`, with `LICENSE` in its `files`
  and a copy of the root `LICENSE` in its directory. A new package copies it.

## Deliberate duplication: do not "clean this up"

| Kept twice | Why |
| --- | --- |
| `unroutable`, in `openapi-hono/src/routable.ts` and `openapi-codegen/src/emit/routable.ts` | the runtime refuses the route and the generator warns. Importing one from the other would make the runtime a dependency of the generator. Change both together |
| `tsconfig.base.json`, `scripts/tsconfig.json` and `biome.json`, beside alxia and nxgt-data | one skeleton, the strictest, chosen by the owner on 2026-10-02 (softistx/nxgt-data#143, then this copy). Each repository releases on its own, so the files are copied, not shared: the compiler options and the rules are alxia's, byte for byte; only the comment in `scripts/tsconfig.json` names its own repository. Change all three copies together. The one local addition is `packages/openapi-nuxt/biome.json` (`"root": false`, `extends` the root), which turns off `noUnusedVariables` and `noUnusedImports` for `**/*.vue` because Biome cannot see a binding used only in `<template>`; the root stays identical |
| `scripts/publish.ts` and `scripts/publish/*`, from nxgt-core | copies of nxgt-core's publish script (pack once, skip versions already on npmjs, E409 "staged" is a skip, token from `$NPM_TOKEN` only, one registry), adapted by nothing but nxgt-core's own changes, except the retry (`retry.ts`, its spec and its wiring in `package.ts`), in the row below. Each repository releases on its own, so they are copied, not shared. Change them from nxgt-core's, not here |
| `LICENSE`, at the root and in each `packages/*/` | npm ships only the `LICENSE` in the package's own directory. `verify:artifacts` fails a tarball without one. Change them all together |
| `scripts/publish/retry.ts` and `retry.spec.ts` | byte copies of nxgt-data's (softistx/nxgt-data#461) and nxgt-janus's (softistx/nxgt-janus#1032): the retry of a transient npmjs failure, not shared since each repository releases on its own. A fix to one belongs in the others. `package.ts` wires it in; that file and `package.retry.spec.ts` follow each repository's own `package.ts` |
| `scripts/verify-artifacts.ts` and `scripts/artifacts/`, beside nxgt-janus, nxgt-data and nxgt-core, and `scripts/workspace.ts` and `scripts/newest-peers.ts`, beside alxia and nxgt-data | each repository releases on its own, so the skeleton is copied, not shared. The four copies of `verify-artifacts.ts` are split module for module and hold the same three checks: the test-code check, the guard that reports an unbuilt package as `no dist/`, and `missingFiles`, whose spec holds that a `files` entry `dis` is not covered by `dist/`. This copy, nxgt-data's, alxia's and bumail's hold two more, which alxia took from bumail (softistx/alxia#32), nxgt-data from alxia (softistx/nxgt-data#144) and this copy from nxgt-data: `imports.ts` with `declarations.ts`, the undeclared-import check, and `accessProblems` in `manifest.ts`. nxgt-janus, nxgt-core and nxgt-telemetry hold them too. The four files, `imports.ts`, `imports.spec.ts`, `declarations.ts` and `declarations.spec.ts`, are byte copies of nxgt-data's (softistx/nxgt-data#192): the `#!` skip (softistx/alxia#79, softistx/nxgt-data#146), `scanFailure` and the bin spec are nxgt-data's, and this copy's earlier drift (its own fixtures) is gone. `scripts/workspace.ts` and `scripts/newest-peers.ts`, with their specs and the "Newest peers" job in `nightly.yml`, are alxia's, by way of nxgt-data's. `workspace.ts` is unchanged except for its comment. This `newest-peers.ts` is nxgt-data's with two changes: it reads no `examples/*`, which this repository has none of, and two carets of one major count as one range, the narrower (`agreed`), where nxgt-data's and alxia's fail on any two ranges that differ. `workspace.ts` prints a package's output only once it exits, as alxia's does, where `bun run --filter` streamed it: a package that hangs leaves nothing in the log for its wave. `emit.ts`, the declaration-emit check over `test/declarations/`, comes from softistx/alxia#87; this copy takes the tsc run as a parameter and has `emit.spec.ts`, and compiles with Bun's types where alxia's #87 had `types: []`; alxia's copy takes all of it back in softistx/alxia#94, and nxgt-data (softistx/nxgt-data#146), nxgt-janus (softistx/nxgt-janus#186) and nxgt-core (softistx/nxgt-core#173) carry the same module and spec, so the copies were in step until the `nodenext` pass below, which nxgt-data and this copy hold and nxgt-janus and nxgt-core do not yet. This copy lacks nxgt-core's `browser.ts`, a check for the `browser` export condition, which no package here declares. `siblings.ts` and its spec are byte copies of nxgt-data's (softistx/nxgt-data#193, #194): `siblings.ts` reads each source `package.json` for the spec, and is exact rather than `Bun.semver.satisfies`, because a lock stale within one minor packs `^0.19.0` beside 0.19.1, which satisfies it and lets a consumer keep 0.19.0, and `satisfies` answers `true` for `garbage!!`, `latest` and `''`. `manifest.ts` also refuses a `workspace:` left in a packed field. Outside `scripts/artifacts/`, `check-changesets.ts` is nxgt-janus's alone, and `check-nxgt-versions.ts` with its weekly `nxgt versions` workflow is nxgt-janus's, copied into nxgt-data and nxgt-core by softistx/nxgt-data#139 and softistx/nxgt-core#158, and here since `@softistx/openapi-codegen` took `@softistx/zod` from outside, as an optional peer and a devDependency (softistx/nxgt-http, "exact scalar validation"): `scripts/check-nxgt-versions.ts`, its spec and `.github/workflows/nxgt-versions.yml` are copies of nxgt-janus's, with the root script `nxgt:outdated`; the spec differs by the one package its `read` test expects (`@softistx/zod` here, as nxgt-core's expects `@nxgt/ory-sdk`) and by `latestOf`, which here reads `@softistx/*` from npmjs too (`/latest`, no token, no npm.softistx.com), where nxgt-janus's still reads it from npm.softistx.com with `$NPM_REGISTRY_TOKEN`, and the script's header and the workflow's comments and issue text say what this repository peers (`@softistx/zod` by `^0.3.0`, so a new minor needs the peer widened with a changeset), as nxgt-core's and nxgt-data's copies adapt theirs. It tracks `@nxgt/*` devDependencies from outside the repository; the siblings, by `workspace:^`, it leaves out. A package that takes one from outside brings the check with it. `types.ts`, `resolve-types.ts` and their specs, the check that each `.d.ts` import's types reach a consumer, are byte copies of nxgt-data's (softistx/nxgt-data#195) in all six repositories, with nxgt-data's `imports.ts`, which exports `RUNTIME_FIELDS` and `isRuntime` for it, and a `typesReachConsumer` stage after `importsDeclared` in `verify-artifacts.ts`. A check added to one copy is a check to port to the others. `build.ts`'s rewrite of the emitted declarations (the `withExtensions` loop and the `declarationSpecifiers` check that it missed nothing), `dts-imports.ts` with its spec, and `emit.ts` (a second pass under `nodenext`) are byte copies of nxgt-data's 0895cc1, itself from nxgt-graphql#53 and nxgt-zod#6; `emit.spec.ts` differs from it only in its temp-directory prefix. nxgt-data's AGENTS.md lists nxgt-janus, nxgt-core, nxgt-telemetry, nxgt-di and alxia as still emitting extensionless declarations (as of 2026-10-09, not re-measured here). `nodenext.ts` and its spec, the consumer compiled under `module: nodenext` with `skipLibCheck: false`, are this repository's own (softistx/nxgt-http#132) and owed to the others |
| How a request is read and refused, in `openapi-hono/src/route/` (`validate.ts`, `parameters.ts`, `body.ts`) and `openapi-msw/src/request/read-request.ts` | the mock answers with the server's 400, with the same issues in the same order. The engine reads through Hono's `Context`, which the mock has no use for, and the mock depending on the runtime would pull in Hono. Change both together |
| The pinned `tsp compile` and its drift check, in `openapi-codegen/test/typespec.ts` and `typespec/test/generate.ts` | neither can import the other: `@softistx/typespec` reaching into the generator's `test/` is a relative import into a sibling, and the generator depending on `@softistx/typespec` is a cycle. Change both together |
| alxia's `RouteOperation`, `StatusCode` and `eventStream` (one schema, or one per event name), in `openapi-codegen/test/alxia/core.ts`; its router's rules, in `openapi-codegen/src/emit/alxia/routable.ts`; and its `ValidationErrorBody`, `{ error: 'validation', issues }`, in `openapi-codegen/src/ir/validation-errors.ts` | alxia lives in `softistx/alxia`, and the generator depends on no framework it writes for: the stand-in types the fixtures' `alxia.ts` is checked against, the warning for a path alxia's `compilePath` would refuse, and the 400 the client files declare with `alxia` alone. Change them when alxia's `app/route-operation.ts`, `types/status.ts`, `sse/event-stream.ts`, `sse/named-events.ts`, `errors/errors.ts` or `router/router.ts` change |
| `GRAPHQL_SCALARS`, in `packages/typespec/test/scalars/index.ts` | the names `@nxgt/graphql-scalars` ships, beside its `ScalarName`: the parity the registry spec holds `lib/scalars/` to. Importing the package would make a devDependency of a repository outside this one. Change it when that package adds or renames a scalar |
| `scripts/close-released-issues.ts`, `close-released-issues-lib.ts`, `close-released-issues-git.ts` and `close-released-issues.spec.ts`, from nxgt-core | canonical copies of nxgt-core's `plugins/nxgt-issues/scripts/release/` (the library-repository recipe in that plugin's README), byte for byte: they close the issues a release fixed. The `close-issues` job of `publish.yml` runs them after the publish, with `issues: write` alone, and `continue-on-error` so a failure never reddens the release. Do not edit them here: re-copy all four with `git show origin/develop:plugins/nxgt-issues/scripts/release/<file>` when nxgt-core changes them. They read the `published-packages` output `scripts/publish.ts` writes to `$GITHUB_OUTPUT` |
| `openapi-codegen/test/fixtures/shared-components/` | a copy of the `openapi/components/` that nxgt-core's `@nxgt/shared-openapi` publishes: real split fragments for the loader and the `split` fixture. It is a fixture, not a dependency |

## Conventions

- Biome, with tabs and single quotes. Run `./node_modules/.bin/biome check
  --write` before committing, and `bunx biome ci` must pass, as in CI.
- Commit messages and PR titles follow the global Conventional Commits rule
  ("Commits" in `~/.claude/CLAUDE.md`).
- A repository script is a TypeScript file run by Bun, with Bun Shell, not a
  `.sh`.
- **Imports carry no extension**: `import { operations } from
  '../generated/operations'`, not `'…/operations.js'`. Every tsconfig here
  resolves as a bundler does, and Bun runs the specs the same way. The
  generated code follows it too: `importExtension` defaults to `''`, and an
  app under `nodenext` sets `'.js'`. The READMEs' examples carry none.
  The one place an extension is added is the built `.d.ts`, by `build.ts`.
- **A package's `README.md` is its package page.** It is read by someone who
  has never seen this repository: organize it by section, with a copy-paste
  example each, and never name a private application.
- Specs live next to the code they test (`*.spec.ts`), and files are
  organised in folders by role (`client/`, `request/`, `reply/`,
  `middleware/`…), not flat.

## Known state

`bun run test` is **1297 pass, 0 fail** on 2026-10-11: datasource-rest 26, httpyz 99, httpyz-query 14,
openapi-codegen 499, openapi-hono 31, openapi-httpyz 28, openapi-msw 21, openapi-nuxt 36, typespec 345,
scripts 198 (the 59 of the close-released-issues spec and the 16 of the check-nxgt-versions spec included). On macOS, run it with `TMPDIR` outside `/var/folders`: the
generator's `shared-components` symlink spec fails where the temporary
directory sits behind a symlink. It runs one process per package, through `scripts/workspace.ts`, and each
package's `test` script writes the generated fixtures its specs import first;
then `bun test ./scripts/` runs the repository scripts' own specs.
Treat any failure as yours.

**A stale `packages/typespec/dist` is a trap.** The TypeSpec compiler loads
the library from `dist/`, so after pulling `develop` without building, about
42 typespec specs fail with errors that name no cause
(`missing-implementation: Extern declaration must have an implementation in
JS file`). The package's `test` script therefore runs
`scripts/check-dist-fresh.ts` first, which fails with "dist is older than
`<file>`: run `bun run build` first" when a non-spec file under `src/` is
newer than `dist/index.js`, or `dist` is missing (`lib/*.tsp` is read in
place, so it never makes `dist` stale). CI builds before
it tests, so it never trips there. The script is in the root `scripts/`, not
in the package, so it is not published.

**The generated code compiles under the strictest settings.** It lands in an
app's own source, so the app's `tsconfig` checks it, whatever that holds:
`noUnusedLocals`, `exactOptionalPropertyTypes`,
`noPropertyAccessFromIndexSignature` and the rest. `bun run typecheck` ends
with `typecheck:generated`, which checks every fixture of every package
against `tsconfig.generated.json`, with those options on, and against the
built packages, as an app sees them. The specs call that same generated code,
never a hand-written copy of it. A fixture that fails here is a generator
bug, not a fixture to exclude.
