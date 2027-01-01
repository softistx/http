# The build and the artifact check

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
  in `duplication.md` says what this copy has and lacks.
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
  hides it (softistx/http#132). `build.ts` therefore gives every relative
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

- **An asset ships only if it is outside `dist`.** The codegen docs are in
  `files` for that reason.
