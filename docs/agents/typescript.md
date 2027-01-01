# TypeScript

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
    `tsc --emitDeclarationOnly` (`build-and-artifacts.md`), as do `verify:artifacts`'
    consumer checks;
  - a `check` script shadows it: `bun check` in this repository, at the root
    or anywhere under it without a `package.json` of its own, runs
    `biome check`. Only a package without a `check` script reaches the
    built-in.
  Revisit when it can follow the installed `typescript`, or when TypeScript
  7 is the floor of the peer range.
