---
"@softistx/openapi-codegen": minor
---

The generated `alxia.ts` now imports `eventStream` from `@softistx/alxia` (renamed from `@alxia/core`), and its JSDoc names `@softistx/alxia` and `@softistx/alxia-openapi`. An app still on `@alxia/*` stays on the previous codegen minor, or migrates with alxia's [migration guide](https://github.com/softistx/alxia/blob/develop/packages/core/docs/guide/migrating-from-alxia-scope.md) in the same PR; otherwise the regenerated file fails with `Cannot find module '@softistx/alxia'`.
