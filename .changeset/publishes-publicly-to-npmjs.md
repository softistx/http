---
'@softistx/datasource-rest': patch
'@softistx/httpyz-query': patch
'@softistx/httpyz': patch
'@softistx/openapi-codegen': patch
'@softistx/openapi-hono': patch
'@softistx/openapi-httpyz': patch
'@softistx/openapi-msw': patch
'@softistx/openapi-nuxt': patch
'@softistx/typespec': patch
---

Publishes publicly to npmjs: `publishConfig` is `{ registry: "https://registry.npmjs.org", access: "public" }`, and the README no longer asks for a registry token. A registry that proxies npmjs keeps working.
