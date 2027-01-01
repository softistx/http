# Known state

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
