# The emitter

`@softistx/typespec` is a TypeSpec emitter as well as a library: it compiles a
spec to OpenAPI with `@typespec/openapi3`, and writes each `@queryMethod` as a
real `QUERY` when the document is OpenAPI 3.2. It also emits a shared
response or header once under `components`, and `servers` on one path
([below](#shared-responses-shared-headers-and-path-servers)).

## The smallest setup

Install the optional peer the emitter runs, then emit with this package in
place of `@typespec/openapi3`:

```sh
bun add -d @softistx/typespec @typespec/openapi3
```

```yaml
# api/tspconfig.yaml
emit:
  - '@softistx/typespec'
options:
  '@softistx/typespec':
    openapi-versions: ['3.2.0']
    emitter-output-dir: '{project-root}/../openapi'
    output-file: openapi.yaml
```

```tsp
// api/main.tsp
import "@typespec/http";
import "@softistx/typespec";

using Http;
using Nxgt;

@service(#{ title: "Library" })
@operationIds
namespace Library;

model BookCriteria {
  titles: string[];
}

@route("/books")
interface Books {
  @post @queryMethod @route("/search")
  search(@body criteria: BookCriteria): string[]; // searchBooks
}
```

`tsp compile api` writes `openapi.yaml`. The `tsp init` template already emits
with this emitter, with OpenAPI 3.1 by default and no `@queryMethod`; using
one requires `openapi-versions: ["3.2.0"]`
([Getting started](getting-started.md)).

## Why an emitter

`@typespec/http` 1.17 declares no `QUERY`, so a spec writes a `@post` and
`@queryMethod` marks it. `@typespec/openapi3` can only emit a `post`. The
emitter finishes the job the mark started: in OpenAPI 3.2, which has a
`query` operation, the document says `query`.

## What it does

It runs `@typespec/openapi3` with the options it was given, the same ones
under the same names (`openapi-versions`, `emitter-output-dir`,
`output-file`, `file-type`…), and writes the same files. Then, in each
OpenAPI 3.2 document, each marked `post` becomes a
`query` operation, in place in its path item and without `x-nxgt-method`:

```yaml
# openapi.yaml
/books/search:
  query:
    operationId: searchBooks
```

| Case | Result |
| --- | --- |
| a marked `@post`, `openapi-versions: ['3.2.0']` | a `query` operation |
| a marked `@post`, any version below 3.2 in `openapi-versions`, or none (the default, 3.0.0) | the error `query-method-needs-openapi-3.2` on each marked operation; nothing is emitted |
| a marked `@post`, `@typespec/openapi3` in `emit` | the error `query-method-needs-nxgt-emitter` |
| no marked operation | byte-identical to `@typespec/openapi3`'s, in any version |

Both errors, with their fix, are in [troubleshooting](../troubleshooting.md).
A path item that already has a `query` is left alone. The emitter adds no
option of its own.

Its options are checked with `@typespec/openapi3`'s schema, so a typo is
`invalid-schema`, as under `@typespec/openapi3`. `tsp compile --dry-run`
works, `new-line: crlf` is kept, and the document's format (YAML or JSON) is
read from its text, not from the file name.

**The default output folder changes with the emitter.** With
`emitter-output-dir` unset, the files go to `tsp-output/@softistx/typespec`,
where `@typespec/openapi3` wrote `tsp-output/@typespec/openapi3`. Set
`emitter-output-dir` (the template does) to keep a path.

`@typespec/openapi3` is loaded only when emitting, so a spec that only
imports the library, `tsp compile --no-emit`, does not need it installed.

## Shared responses, shared headers and path servers

`@typespec/openapi3` writes every response and header in full at each
operation, and `@server` only reaches the document's `servers`. Three
decorators ask the emitter for the rest, with no post-processing of the JSON.
They need this emitter: with `@typespec/openapi3` in `emit` each is the error
`shared-needs-nxgt-emitter`, since it would write the copies or drop the
servers without a word.

```tsp
import "@typespec/http";
import "@softistx/typespec";

using Http;
using Nxgt;

@service(#{ title: "Example" })
@server("https://api.example.com", "Main")
namespace Example;

model NoStore {
  @sharedHeader("NoStore")
  @header("cache-control")
  cacheControl: "no-store";
}

@sharedResponse
@error
model Unauthorized {
  ...NoStore;
  @statusCode code: 401;
  message: string;
}

@route("/items") @get op listItems(): { @body items: string[] } | Unauthorized;

@route("/users")
@pathServer("https://users.example.com", "Users")
@get op listUsers(): { @body users: string[] } | Unauthorized;
```

```yaml
# openapi.yaml (extract)
paths:
  /items:
    get:
      responses:
        '401':
          $ref: '#/components/responses/Unauthorized'
  /users:
    servers:
      - url: https://users.example.com
        description: Users
    get:
      responses:
        '401':
          $ref: '#/components/responses/Unauthorized'
components:
  headers:
    NoStore:
      required: true
      schema: { type: string, enum: [no-store] }
  responses:
    Unauthorized:
      description: Access is unauthorized.
      headers:
        cache-control:
          $ref: '#/components/headers/NoStore'
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/Unauthorized'
servers:
  - url: https://api.example.com
    description: Main
```

| Decorator | On | Result |
| --- | --- | --- |
| `@sharedResponse(name?)` | a response model | each reply of that model, whatever the operation, is one entry of `components.responses` (named after the model unless `name` is given) and a `$ref` at each use |
| `@sharedHeader(name?)` | a model property that is a `@header` | the header is one entry of `components.headers` (named after the property unless `name` is given) and a `$ref` at each response that carries it |
| `@pathServer(url, description?, parameters?)` | an operation | `servers` on the operation's path item; the other paths keep the document's. Repeated on the operations of one path, the servers add up |

What to know:

- **A response header only.** `components.headers` holds response headers.
  `@sharedHeader` on a request `@header` or on a body property is the error
  `shared-header-misplaced`; the mark never stays in the document.
- **A shared response is the whole reply**: description, headers and content.
  A model with several statuses (`@statusCode code: 400 | 404`) is one
  component per status, `Name400` and `Name404`, since their descriptions
  differ.
  Two shared responses, or two shared headers, of one name that differ are the
  error `shared-component-conflict`: the first is the component, the other
  stays inline. A name is letters,
  digits, `.`, `_` and `-` (`invalid-component-name` otherwise).
- **A `@pathServer` is for a path item, not an operation**: `get` and `post`
  of one route share it. The same server on several operations of one path is
  written once; one URL with a different description or variables on another
  is the error `path-server-conflict`, and the first is the one emitted.
- **Server variables** are `@server`'s third parameter: each property is a
  variable, its default the variable's `default` (`""` without one), its
  `@doc` the `description`, and a literal, enum or union of literals type its
  `enum`. As with `@server`, a variable is a string (a string, a string enum
  or a union of strings: `path-server-invalid-variable` otherwise), and each
  `{name}` of the URL needs its property (`path-server-missing-variable`).

  ```tsp
  @route("/jmap")
  @pathServer("{origin}{basePath}", "Mail", {
    @doc("The mail origin") origin: string = "https://mail.example.com",
    @doc("Where it is mounted") basePath: string = "/jmap",
  })
  @get op session(): string;
  ```

  ```yaml
  /jmap:
    servers:
      - url: '{origin}{basePath}'
        description: Mail
        variables:
          origin:
            default: https://mail.example.com
            description: The mail origin
          basePath:
            default: /jmap
            description: Where it is mounted
  ```
- **Several services** keep their own: each decorator marks the object the
  emitter writes for its own operation or header, and the emitter reads and
  takes off those marks per document, so the same path in two services, a
  dotted service name or a nested service never mixes them.
- **Operations of a `@sharedRoute`** merge into one in the document; their
  servers add up, and each one's shared responses are hoisted.
- **`@typespec/versioning` is not verified.** A shared response is marked on
  the operation at emit time, and nothing here tests a versioned service,
  whose operations the versioning library clones: shared responses on a
  versioned service may stay inline, and a `@pathServer`'s servers may be missing.
- **Nothing changes without them.** A spec that uses none of the three emits
  byte-identical output, and the hoisting is the same in 3.1 and 3.2.
- `@softistx/openapi-codegen` generates a document with `$ref` responses and
  headers as it does the inline copies.

## What follows downstream

| Step | What it does with the `query` operation |
| --- | --- |
| `@softistx/openapi-codegen` | generates `method: 'query'` in the `operations` table |
| `@softistx/openapi-hono` | serves it with `.query(path, handler)` |
| `@softistx/httpyz` client | sends `QUERY`; its `cache()` and retries treat it like a `GET`, keyed by its body |

A hand-written OpenAPI document may still carry a `post` with
`x-nxgt-method: query`, which the generator marks `queryMethod: true`; a
TypeSpec spec no longer emits one.

The handler of the 3.2 case, wired as the fixture's spec does:

```ts
import { Hono } from 'hono';
import { createRoutes } from './generated/hono';

const app = new Hono();
createRoutes(app, { validateResponses: true }).query('/books/search', (c) =>
	c.json(
		{
			items: [],
			total: c.req.valid('json').titles.length,
			page: 1,
			pageSize: 20,
			pageCount: 0,
		},
		200,
	),
);

const reply = await app.request('/books/search', {
	method: 'QUERY',
	body: JSON.stringify({ titles: ['Dune', 'Emma'] }),
	headers: { 'content-type': 'application/json' },
});
```

## A QUERY on the wire

A real `QUERY` is not a `POST`, so the path from the browser to the handler
has to accept the method:

- **The server's HTTP stack.** Recent Node and Bun accept `QUERY`, and Hono
  routes it. Check the runtime and any framework or adapter between the
  socket and Hono.
- **Proxies, gateways and CDNs.** Some refuse a method they do not know, or
  do not cache it. If one in front of the service does, take off
  `@queryMethod` and use a `@post`, which goes through everything.
- **CORS.** `QUERY` is not a CORS-safelisted method, so a browser always sends
  a preflight, and the server must list `QUERY` in `Access-Control-Allow-Methods`.

## Without the emitter

The library, its decorators and the linter do not depend on the emitter, but
a spec that uses `@queryMethod` must emit with it: `@typespec/openapi3` alone
reports `query-method-needs-nxgt-emitter`. More on the decorator, its checks
and its errors, in [Operation ids](operation-ids.md#a-query-in-openapi-32).
