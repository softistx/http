# @softistx/openapi-nuxt

## 0.4.3

### Patch Changes

- [#219](https://github.com/softistx/http/pull/219) [`0aee9e9`](https://github.com/softistx/http/commit/0aee9e96188b6d043b8e7050de6772693a26ab3a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Publish on npmjs with public access: no token or scope mapping is needed to install.
- Updated dependencies [[`0aee9e9`](https://github.com/softistx/http/commit/0aee9e96188b6d043b8e7050de6772693a26ab3a)]:
  - @softistx/httpyz-query@0.3.2
  - @softistx/httpyz@0.6.2
  - @softistx/openapi-httpyz@0.4.2

## 0.4.2

### Patch Changes

- [#217](https://github.com/softistx/http/pull/217) [`9311d00`](https://github.com/softistx/http/commit/9311d005d078ce728aa31e8b067f1455cd36cebb) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Raise the `@nuxt/kit` and `@nuxt/schema` dependency ranges to `^4.7.0`.

## 0.4.1

### Patch Changes

- [#195](https://github.com/softistx/nxgt-http/pull/195) [`e414189`](https://github.com/softistx/nxgt-http/commit/e414189ccd9d1b916fda2e20234bc3bb7635c125) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Publishes publicly to npmjs: `publishConfig` is `{ registry: "https://registry.npmjs.org", access: "public" }`, and the README no longer asks for a registry token. A registry that proxies npmjs keeps working.
- Updated dependencies [[`e414189`](https://github.com/softistx/nxgt-http/commit/e414189ccd9d1b916fda2e20234bc3bb7635c125)]:
  - @softistx/httpyz-query@0.3.1
  - @softistx/httpyz@0.6.1
  - @softistx/openapi-httpyz@0.4.1

## 0.4.0

### Minor Changes

- [#188](https://github.com/softistx/nxgt-http/pull/188) [`4ff65e7`](https://github.com/softistx/nxgt-http/commit/4ff65e73fa074a439cc9b920e910dc1605d65f7d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The package moved from `@nxgt/openapi-nuxt` (npm) to `@softistx/openapi-nuxt` on GitHub Packages, private. Nothing in the API changed: replace `@nxgt/openapi-nuxt` with `@softistx/openapi-nuxt` in your imports and `package.json`, and add the `@softistx` scope to `bunfig.toml` with a token that has `read:packages`. `@nxgt/openapi-nuxt` gets no new version.

### Patch Changes

- Updated dependencies [[`4ff65e7`](https://github.com/softistx/nxgt-http/commit/4ff65e73fa074a439cc9b920e910dc1605d65f7d), [`4ff65e7`](https://github.com/softistx/nxgt-http/commit/4ff65e73fa074a439cc9b920e910dc1605d65f7d), [`4ff65e7`](https://github.com/softistx/nxgt-http/commit/4ff65e73fa074a439cc9b920e910dc1605d65f7d)]:
  - @softistx/httpyz-query@0.3.0
  - @softistx/httpyz@0.6.0
  - @softistx/openapi-httpyz@0.4.0

## 0.3.4

### Patch Changes

- Updated dependencies [[`56b58a1`](https://github.com/softistx/nxgt-http/commit/56b58a159dcbe66f41573ce1d3fc964191b4dd21)]:
  - @nxgt/httpyz@0.5.0
  - @nxgt/httpyz-query@0.2.6
  - @nxgt/openapi-httpyz@0.3.3

## 0.3.3

### Patch Changes

- [#135](https://github.com/softistx/nxgt-http/pull/135) [`4119aab`](https://github.com/softistx/nxgt-http/commit/4119aabe54168123513f993690fc685da90eba9e) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Types resolve under `moduleResolution: nodenext` (and `node16`). The published `.d.ts` files imported their siblings without an extension (`from './client/types'`), which those resolutions do not follow in an ES module package, so `HttpClient`, `HttpClientOptions` and every other type read through such an import were `any` there, and `skipLibCheck: true` hid it. The declarations now name their files (`./client/types.js`); `bundler` resolution reads them the same. A project that builds on these types under nodenext gets real checking, so it may report errors it did not before.
- Updated dependencies [[`2032544`](https://github.com/softistx/nxgt-http/commit/20325446fdab8ce2695e101a615375dc91986480), [`4119aab`](https://github.com/softistx/nxgt-http/commit/4119aabe54168123513f993690fc685da90eba9e), [`3bc404c`](https://github.com/softistx/nxgt-http/commit/3bc404c0d57dce1152bd5dc07503ec3344dc8efe)]:
  - @nxgt/httpyz@0.4.0
  - @nxgt/httpyz-query@0.2.5
  - @nxgt/openapi-httpyz@0.3.2

## 0.3.2

### Patch Changes

- [#96](https://github.com/softistx/nxgt-http/pull/96) [`df0cea6`](https://github.com/softistx/nxgt-http/commit/df0cea6c1f57616de55cc909f7e4faebcb65590d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Build and type-check under a stricter `tsconfig` — `exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `noUnusedLocals` and the rest — so the published declarations compile under any of them in an application. Nothing a caller sees changes: only an internal type of the template that writes the client is widened.
- Updated dependencies [[`df0cea6`](https://github.com/softistx/nxgt-http/commit/df0cea6c1f57616de55cc909f7e4faebcb65590d), [`df0cea6`](https://github.com/softistx/nxgt-http/commit/df0cea6c1f57616de55cc909f7e4faebcb65590d)]:
  - @nxgt/httpyz-query@0.2.4
  - @nxgt/httpyz@0.3.3

## 0.3.1

### Patch Changes

- [#99](https://github.com/softistx/nxgt-http/pull/99) [`6611e89`](https://github.com/softistx/nxgt-http/commit/6611e8918a93567a48d00ccea41ae6b134b37131) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept TypeScript 7: the `typescript` peer is `^6.0.3 || ^7.0.0`, as in every `@nxgt` package of this repository, so a project on TypeScript 7.0 installs without an incorrect-peer warning.
- Updated dependencies [[`6611e89`](https://github.com/softistx/nxgt-http/commit/6611e8918a93567a48d00ccea41ae6b134b37131)]:
  - @nxgt/httpyz@0.3.2
  - @nxgt/httpyz-query@0.2.3
  - @nxgt/openapi-httpyz@0.3.1

## 0.3.0

### Minor Changes

- [#45](https://github.com/softistx/nxgt-http/pull/45) [`d95f20e`](https://github.com/softistx/nxgt-http/commit/d95f20edf4b8359248e1261e4e919ebc6b6242e9) Thanks [@SteveGT96](https://github.com/SteveGT96)! - TanStack Query for the bound client, with `query: true` in the module's options and `@tanstack/vue-query` and `@nxgt/httpyz-query` installed:
  
  - `useApiQuery('get', '/items/{id}', { param: { id } })` is `useQuery` of an operation. Its input may hold refs, and the query follows them.
  - `useApiMutation('post', '/items')` is `useMutation` of one. Its `mutate()` takes the operation's input.
  - `useApiQueries()` gives the query options of `@nxgt/httpyz-query`, for `useQuery`, `useInfiniteQuery` or a query key to invalidate.
  
  The module installs Vue Query: one `QueryClient` per request, and what SSR fetched goes to the browser in the payload, with a default `staleTime` of 5 s. `query: { plugin: false }` is for an app that installs its own. The new subpath `@nxgt/openapi-nuxt/query` holds what the module writes into the app.

## 0.2.1

### Patch Changes

- [#43](https://github.com/softistx/nxgt-http/pull/43) [`b113b06`](https://github.com/softistx/nxgt-http/commit/b113b066220f190695b6cfb6793244d2f5605b77) Thanks [@SteveGT96](https://github.com/SteveGT96)! - README: with `@nxgt/openapi-hono` 0.3.0 and a regenerated `hono.ts`, `c.env.event` is typed in the handlers of `createRoutes(createHonoApp())` too; the trap that said otherwise is gone.
- Updated dependencies []:
  - @nxgt/openapi-httpyz@0.3.0

## 0.2.0

### Minor Changes

- [#41](https://github.com/softistx/nxgt-http/pull/41) [`1e56ca8`](https://github.com/softistx/nxgt-http/commit/1e56ca82a5eb82514e88001a0fabc5a239c58237) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Two presets:
  
  - `useApiData(key?, (api, { signal }) => …, options?)` is `useAsyncData`
    whose handler receives the client. A reply comes back without its
    `Response`, which the SSR payload cannot carry: `{ status, type, data }`,
    narrowed by its status. The key is optional, as it is for `useAsyncData`.
  - `createHonoApp()` is `new Hono<{ Bindings: { event: H3Event } }>()`, so
    `c.env.event` is typed. It is auto-imported in the server's files and
    exported by `@nxgt/openapi-nuxt/hono`. `hono` is an optional peer.

## 0.1.0

### Minor Changes

- [#37](https://github.com/softistx/nxgt-http/pull/37) [`813905d`](https://github.com/softistx/nxgt-http/commit/813905d26df0dc8bab10ed9bcbce491205c6a0ab) Thanks [@SteveGT96](https://github.com/SteveGT96)! - New package: a Nuxt module for the generated operations. It serves your
  Hono app in Nitro under a prefix (`/api` by default), and auto-imports
  `useApi()`, a client bound to your spec. During SSR, `useApi()` calls the app
  in process, carrying the incoming request's cookies and headers; in the
  browser, it calls the same origin.
