# Error replies

`@softistx/typespec` declares the error replies the `@nxgt/*` packages send, so a
spec names them instead of describing them again.

## A whole spec

```yaml
# api/tspconfig.yaml
emit:
  - '@softistx/typespec'
options:
  '@softistx/typespec':
    openapi-versions: ['3.1.0']
    emitter-output-dir: '{project-root}/../openapi'
    output-file: openapi.yaml
```

The spec is split by tag, as it grows: `main.tsp` imports the files and
declares the service, `shared.tsp` holds what several tags use, and each tag
has one file with its models and its interface, errors included. A tag file past about 250 lines becomes a folder named after
the tag (`posts/routes.tsp`, `posts/examples.tsp`), and `shared/` replaces
`shared.tsp` the same way. A group of headers that only one tag uses stays in
that tag's file as an `alias` of a model literal, which emits no schema
([Headers](headers.md#a-headers-group-in-a-tag-file)).

```tsp
// api/main.tsp
import "@typespec/http";
import "./posts.tsp";

using Http;

@service(#{ title: "Blog" })
namespace Blog;
```

```tsp
// api/posts.tsp
import "@typespec/http";
import "@softistx/typespec";

using Http;
using Nxgt;

namespace Blog;

model Post {
  @visibility(Lifecycle.Read) id: string;
  @minLength(1) title: string;
  body: string;
}

@route("/posts")
@tag("Posts")
interface Posts {
  @get getPost(@path postId: string): Post | NotFound;
}
```

```ts
// openapi-codegen.config.ts
import { defineConfig } from '@softistx/openapi-codegen';

export default defineConfig({
	input: 'openapi/openapi.yaml',
	output: 'src/generated',
	hono: true,
});
```

```sh
bunx --no-install tsp compile api && bunx nxgt-openapi generate
```

A Hono handler then answers the 404 with the generated type. The generated
`hono.ts` imports
[`@softistx/openapi-hono`](https://github.com/softistx/nxgt-http/blob/develop/packages/openapi-hono/README.md),
and its validators `zod`: install them with `hono`.

```sh
bun add @softistx/openapi-hono hono zod
```


```ts
import { Hono } from 'hono';
import { createRoutes } from './generated/hono';
import type { NotFoundBody } from './generated/types';

const app = new Hono();
createRoutes(app).get('/posts/{postId}', (c) => {
	const body: NotFoundBody = {
		status: 404,
		message: 'errors.not-found',
		timestamp: new Date().toISOString(),
	};
	return c.json(body, 404);
});
```

## The envelope

Every error body is `ErrorBody<Status>`, the envelope of
`@softistx/openapi-hono`'s own replies, which a handler answers with too:

```tsp
model ErrorBody<Status extends integer> {
  status: Status;        // the reply's status, repeated
  message: string;       // an i18n key: errors.not-found
  timestamp: utcDateTime;
}
```

`message` is a key for the client to translate, never a sentence. `status`
is a literal, so the generated type narrows on it:

```ts
export interface NotFoundBody {
	status: 404;
	message: string;
	timestamp: string;
}
```

## The 400

`@softistx/openapi-hono` refuses a request its validators reject with a 400 that
lists every value refused:

```json
{
	"status": 400,
	"message": "errors.validation-failed",
	"timestamp": "2026-09-29T08:00:00.000Z",
	"issues": [
		{ "target": "json", "path": ["title"], "code": "too_small", "message": "Too small" }
	]
}
```

A handler may send a 400 of its own, without `issues`. `BadRequestBody`
describes both, with `issues` optional:

```tsp
@patch patchPost(@path postId: string, @body post: PatchRequest<Post>): Post | BadRequest;
```

The generator declares the validators' 400 itself, as `ValidationErrorBody`,
on every operation that takes a parameter or a body, whether the spec says
so or not. Beside `BadRequest`, the 400 is typed
`BadRequestBody | ValidationErrorBody`. An app that answers a refused request
its own way, through `onValidationError`, turns that off with the generator's
[`validationErrors: false`](https://github.com/softistx/nxgt-http/blob/develop/packages/openapi-codegen/docs/guide/options.md#validationerrors).

## Each response

| Response | Status | Body | Sent when |
| --- | --- | --- | --- |
| `BadRequest` | 400 | `BadRequestBody` | the validators or a handler refuse the request |
| `Unauthorized` | 401 | `UnauthorizedBody` | no credentials, or invalid ones; a `@softistx/janus-hono` guard sends `AuthenticationRequired` instead ([Authentication](auth.md)) |
| `Forbidden` | 403 | `ForbiddenBody` | authenticated, but not allowed; a `@softistx/janus-hono` guard sends `AccessDenied` instead, and `janusErrors()` its own `{ code }` body ([Authentication](auth.md)) |
| `NotFound` | 404 | `NotFoundBody` | nothing is there |
| `Conflict` | 409 | `ConflictBody` | the request conflicts with the resource's state, such as a stale `version` |
| `IdempotencyInProgress` | 409 | `ConflictBody` | the first request with this `Idempotency-Key` still runs; with the `RateLimit-*` headers and `Retry-After` ([Headers](headers.md)) |
| `UnprocessableEntity` | 422 | `UnprocessableEntityBody` | well-formed, but not something the server can act on |
| `IdempotencyKeyReused` | 422 | `UnprocessableEntityBody` | an `Idempotency-Key` sent again with another body; with the `RateLimit-*` headers ([Headers](headers.md)) |
| `TooManyRequests` | 429 | `TooManyRequestsBody` | too many requests; with the `RateLimit-*` headers and `Retry-After` ([Headers](headers.md)) |
| `InternalServerError` | 500 | `InternalServerErrorBody` | the server failed; with `validateResponses`, `@softistx/openapi-hono` sends it with `errors.response-validation-failed` when a reply breaks the spec |
| `ErrorResponse<Status>` | any | `ErrorBody<Status>` | any other status |

Name them in an operation's return type, beside the success:

```tsp
@get getPost(@path postId: string): Post | NotFound | Unauthorized | Forbidden;
```

## Aliases by verb

Most operations of a resource answer the same errors. Each verb has an alias
for them:

| Alias | Responses | Statuses |
| --- | --- | --- |
| `ListErrors` | `BadRequest` | 400 |
| `GetErrors` | `NotFound` | 404 |
| `CreateErrors` | `BadRequest \| Conflict` | 400, 409 |
| `UpdateErrors` | `BadRequest \| NotFound \| Conflict` | 400, 404, 409 |
| `DeleteErrors` | `NotFound` | 404 |
| `AuthErrors` | `Unauthorized \| Forbidden` | 401, 403 |

```tsp
import "@typespec/http";
import "@softistx/typespec";

using Http;
using Nxgt;

@service
namespace Shop;

model User {
  id: uuid;
}

@route("/users")
interface Users {
  @get list(...PageParameters): Page<User> | ListErrors;
  @get get(@path id: uuid): User | GetErrors;
  @post create(@body user: User): User | CreateErrors;
  @patch update(@path id: uuid, @body user: User): User | UpdateErrors;
  @delete delete(@path id: uuid): NoContentResponse | DeleteErrors;
  @get @route("/me") me(): User | AuthErrors;
}
```

An alias is a union, and nothing more: it emits the same OpenAPI as the
responses written out. Combine aliases, and add a response an alias leaves
out:

```tsp
@post create(@body user: User): User | CreateErrors | AuthErrors | TooManyRequests;
```

A union of your own names the errors your routes share:

```tsp
alias WriteErrors = CreateErrors | AuthErrors | TooManyRequests;
```

Do not add a response the alias already holds. `UpdateErrors | NotFound`
declares the 404 twice, and the library warns, `merged-status-reply`. A 409
beside `CreateErrors` or `UpdateErrors`, such as `IdempotencyInProgress`,
warns too: declare the responses one by one there
([Headers](headers.md), [troubleshooting](../troubleshooting.md)).

`AuthErrors` carries the envelope, for a handler's own refusal. A route
whose guard answers the 401 and 403 without a body, as `@softistx/janus-hono`'s
do, declares `AuthenticationRequired | AccessDenied` instead
([Authentication](auth.md)). The two in one operation are an error,
`duplicate-status-reply`.

## Another status, named

`ErrorResponse<503>` works, but its body is emitted inline and generated as
`<Operation>503Response`. For a named schema, declare the body and the
response once:

```tsp
model ServiceUnavailableBody is ErrorBody<503>;

@error
model ServiceUnavailable {
  @statusCode _: 503;
  @body body: ServiceUnavailableBody;
}
```

## Problem replies (RFC 9457)

An API whose errors are [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457)
problems, served as `application/problem+json`, declares them with the
library's problem models. The nxgt envelope stays the default: nothing
changes for a spec that does not name them, and the two mix in one spec.

| Model | Status | Notes |
| --- | --- | --- |
| `Problem` | | the body: `type?` and `instance?` (URI references, `format: uri-reference`, so `/items/1` is valid), `title?`, `status`, `detail?`, and open to extension members (`additionalProperties`) |
| `ProblemResponse<Status, Body = Problem>` | any | an `@error` reply served as `application/problem+json`; the second argument is a body of your own |
| `BadRequestProblem` | 400 | alias of `ProblemResponse<400>` |
| `UnauthorizedProblem<Body = Problem, Challenge = string>` | 401 | with the `WWW-Authenticate` header (required); the first argument is a body of your own, the second fixes the challenge when it is `Fixed<"...">` (`UnauthorizedProblem<ShopProblem, Fixed<"Bearer">>` emits `const: Bearer`), a plain string by default |
| `ForbiddenProblem` | 403 | alias of `ProblemResponse<403>` |
| `NotFoundProblem` | 404 | alias of `ProblemResponse<404>` |
| `ConflictProblem` | 409 | alias of `ProblemResponse<409>` |
| `UnprocessableProblem` | 422 | alias of `ProblemResponse<422>` |
| `UnavailableProblem<Body = Problem>` | 503 | with the optional `Retry-After` header; the argument is a body of your own |
| `AuthProblems` | 401, 403 | `UnauthorizedProblem \| ForbiddenProblem` |
| `NoStoreProblem<Status, Body = Problem>` | any | a problem reply with `Cache-Control: no-store` ([Headers](headers.md#no-store)) |

`status` is required and every other member optional. RFC 9457 makes all of
them optional, and a problem such as a JMAP one (RFC 8620, section 3.6.1)
does not always carry a `title`; `status` stays required because the servers
that send problems always repeat it, and a client reads it from the body.

An extension member goes in a model that extends `Problem`:

```tsp
import "@typespec/http";
import "@softistx/typespec";

using Http;
using Nxgt;

@service(#{ title: "Shop" })
@operationIds
namespace Shop;

model Item {
  id: string;
  name: string;
}

/** A problem with an extension member, for the client to branch on. */
model ShopProblem extends Problem {
  code: string;
}

@route("/items")
interface Items {
  @get @route("/{id}") get(@path id: string): Item | NotFoundProblem | AuthProblems;
  @put @route("/{id}") update(@path id: string, @body item: Item):
    Item | BadRequestProblem | ConflictProblem | ProblemResponse<422, ShopProblem> | UnavailableProblem;
}
```

`type` and `instance` are URI references (RFC 9457, sections 3.1.1 and 3.1.5):
`format: uri-reference`, absolute or relative, so a generated Zod client accepts
`"instance": "/items/1"`. The generator checks them as plain strings.

The 401 and 503 take a body like `ProblemResponse`:
`UnauthorizedProblem<ShopProblem>`, `UnavailableProblem<ShopProblem>`.

A spec that extends `Problem` names its own model differently (`ApiProblem`,
`ShopProblem`): `Problem` is the library's, and reusing the name is a
`duplicate-type-name` error.

Each reply's description is the status's own (the templates carry no doc
comment that would copy into it).

The 401 and 503 carry their headers, so the generated client reads
`WWW-Authenticate` and `Retry-After`. The `error-body-shape` rule accepts a
reply served as `application/problem+json`, whatever its body, so no
`#suppress` is needed; a problem of your own is a model declared with
`@header contentType: "application/problem+json"` ([Linter](linter.md#error-body-shape)).
