# Layering, package by package

They were extracted from `softistx/nxgt-core` on 2026-09-13 with their
history (`git filter-repo`). Before that, the client was `@nxgt/openapi-client`
and then `@nxgt/http-client`, and the Hono runtime was the
`@softistx/openapi-codegen/hono` subpath. Codegen 0.1.0, with that subpath, was
published from nxgt-core; everything after it comes from here.
`@softistx/datasource-rest` followed on 2026-09-14, after its 1.0.3, with its
history: it is an integration of the generated operations, so it lives with
them.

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
