# nxgt-http

Typed HTTP, from both ends: a standalone `fetch` client, and an OpenAPI
generator whose output serves a spec with Hono and calls it with that client.

| Package | | |
| --- | --- | --- |
| [`@softistx/httpyz`](packages/httpyz) | a typed HTTP client over the standard `fetch`: typed paths, replies checked with any Standard Schema, middleware, auth, retries. No spec needed | [readme](packages/httpyz/README.md) |
| [`@softistx/openapi-codegen`](packages/openapi-codegen) | an OpenAPI 3.1/3.2 spec in, TypeScript types and Zod 4 schemas out, from one intermediate representation, so the two never disagree | [readme](packages/openapi-codegen/README.md) |
| [`@softistx/openapi-hono`](packages/openapi-hono) | typed Hono routes for the generated operations, which validate the request, then call the handler | [readme](packages/openapi-hono/README.md) |
| [`@softistx/openapi-httpyz`](packages/openapi-httpyz) | the generated operations, called through an `@softistx/httpyz` client | [readme](packages/openapi-httpyz/README.md) |
| [`@softistx/httpyz-query`](packages/httpyz-query) | TanStack Query options for an `@softistx/httpyz` client's calls, which a cancelled query aborts | [readme](packages/httpyz-query/README.md) |
| [`@softistx/datasource-rest`](packages/datasource-rest) | a REST service called from a GraphQL resolver through the bound client: the caller's token forwarded, reads cached, one error with a code | [readme](packages/datasource-rest/README.md) |
| [`@softistx/openapi-msw`](packages/openapi-msw) | MSW handlers for the generated operations: typed replies, the server's 400, and mocks that fail when they drift from the spec | [readme](packages/openapi-msw/README.md) |
| [`@softistx/openapi-nuxt`](packages/openapi-nuxt) | a Nuxt module: the Hono app served by Nitro, and a typed `useApi()` that calls it in process during SSR | [readme](packages/openapi-nuxt/README.md) |
| [`@softistx/typespec`](packages/typespec) | nxgt's HTTP conventions as a TypeSpec library, upstream of the generator: the error replies the packages send | [readme](packages/typespec/README.md) |

The packages are private, on the self-hosted registry npm.softistx.com (moved from `@nxgt/*` on npm, which gets no new version): map the `@softistx` scope in `bunfig.toml` with `NPM_REGISTRY_TOKEN`, as each README shows. Each package's README shows how to use it, then documents
every function, method, class and type it exports in its **API** section.

## How they fit

```
                openapi.yaml
                     │
            @softistx/openapi-codegen
          ┌──────────┴──────────┐
     hono.ts               operations.ts, types.ts
          │                     │
 @softistx/openapi-hono    @softistx/openapi-httpyz ── @softistx/httpyz ── @softistx/httpyz-query
     (server)                (client)                (TanStack Query)
                              │
          ┌───────────────────┴───────────────────┐
 @softistx/datasource-rest                    @softistx/openapi-msw
      (GraphQL)                             (mocks)

 @softistx/openapi-nuxt: a Hono app of openapi-hono served by Nitro,
                     and the openapi-httpyz client as useApi()

 @softistx/typespec: upstream of it all, a TypeSpec library the spec is
                 written with, compiled to OpenAPI 3.1 or 3.2 first
```

The server and the client read the same generated schemas, so a request the
client's `validate` refuses is one the server would refuse, with the same
issues.

## Development

Bun 1.4.3.

```sh
bun install
bun run build        # first: packages resolve each other through dist/
bun run typecheck
bun run test
bun run verify:artifacts
./node_modules/.bin/biome check --write
```

A change under `packages/` needs a changeset (`bun changeset`). Merging to
`develop` opens a "Version packages" PR, and merging that PR publishes.
[AGENTS.md](AGENTS.md) explains why each of these steps exists.

## License

[MIT](LICENSE), for every package.
