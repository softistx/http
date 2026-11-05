# @softistx/typespec documentation

The [package README](../README.md) is the short version.

| Page | Read it when |
| --- | --- |
| [Getting started](guide/getting-started.md) | starting a new API project from the `tsp init` template, up to a Hono route |
| [The emitter](guide/emitter.md) | emitting the spec with `@softistx/typespec` in `tspconfig.yaml`, or getting a real `QUERY` from a `@queryMethod`, which needs OpenAPI 3.2, or a response or header emitted once under `components`, and `servers` on one path |
| [Request bodies](guide/requests.md) | naming the body of a create, a `PUT` and a `PATCH`: `CreatePostRequest`, `UpdatePostRequest`, `PatchPostRequest` |
| [Error replies](guide/errors.md) | declaring what an operation answers when it fails, with the nxgt envelope or as RFC 9457 problems |
| [Pagination](guide/pagination.md) | listing a collection a page at a time |
| [Authentication](guide/auth.md) | protecting an operation with a `@softistx/janus` session |
| [Scalars](guide/scalars.md) | typing a latitude, a currency, an IP address or a port, and knowing what each pattern leaves out |
| [Scalars and columns](guide/columns.md) | typing ids and addresses, and the columns a row carries |
| [Headers](guide/headers.md) | making a write idempotent, declaring a rate limit or `no-store`, keeping a headers group in a tag file |
| [Sorting](guide/sorting.md) | letting a client filter and sort a list |
| [Operation ids](guide/operation-ids.md) | naming each operation, and so the generated client's method: `list` in `Users` as `listUsers`, any other name as written |
| [Linter](guide/linter.md) | checking a spec against these conventions in `tsp compile`, or turning one rule off |
| [Troubleshooting](troubleshooting.md) | the compiler or the generator refused the spec |
| [Roadmap](roadmap.md) | wondering what is coming |
