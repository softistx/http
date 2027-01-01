# AGENTS.md

Instructions for any coding agent working in `http`.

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

**There are no cycles and there must not be one**, devDependencies included.
A published package cannot depend on a package that depends back on it: the
version bump has no fixed point, and changesets cannot order the release. A
test that needs the other end, as the generator's `dates` routes did, moves to
the package that sits above.

## Commands

```bash
bun run build              # every package, in dependency order; needed before typecheck and tests
bun run typecheck          # tsc, ending with typecheck:generated
bun run test               # every package, then the scripts' specs
bunx biome ci              # as CI; biome check --write fixes
bun run verify:artifacts   # packs, installs and loads every package
bun changeset              # required for a change under packages/
```

## Releasing, in short

Changesets with independent versions; every package is public on npmjs and
published only by `publish.yml`, started by a tag. Merging the "Version
packages" PR publishes nothing by itself. Siblings are depended on by `workspace:^`.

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

## Traps

- `exports` points at `dist/`: after pulling, build before testing, or typespec specs fail with errors that name no cause.
- The generated code must compile under the strictest settings; a fixture that fails there is a generator bug.
- Some code and scripts are kept twice on purpose: read `docs/agents/duplication.md` before de-duplicating or editing under `scripts/`.

## Read before you work

| You touch | Read |
| --- | --- |
| a package's dependencies, peers or a new sibling link; typespec, openapi-nuxt or the generator's layout | `docs/agents/layering.md` |
| `build.ts`, an entry point or `exports`, `files`, `verify:artifacts` or `scripts/artifacts/` | `docs/agents/build-and-artifacts.md` |
| a workflow, the CI selection, a peer range, Biome's version or a red nightly | `docs/agents/ci.md` |
| a tsconfig, an option type, class fields or which type checker runs | `docs/agents/typescript.md` |
| a changeset, a manifest's publishing fields, `publish.ts` or a release | `docs/agents/releasing.md` |
| a file or rule that exists in two places, anything under `scripts/`, refusals in the mock or alxia stand-ins | `docs/agents/duplication.md` |
| a failing or flaky test, the expected test count, generated fixtures | `docs/agents/known-state.md` |
