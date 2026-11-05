# @softistx/typespec

> `@softistx/typespec` is a private package on GitHub Packages; it moved from `@nxgt/typespec` on npm,
> which gets no new version. Map the scope in `bunfig.toml` and give Bun a token with
> `read:packages` (`export GITHUB_TOKEN=$(gh auth token)`):
>
> ```toml
> [install.scopes]
> "@softistx" = { url = "https://npm.pkg.github.com/", token = "$GITHUB_TOKEN" }
> ```

nxgt's HTTP conventions as a [TypeSpec](https://typespec.io) library, so an
API spec states them in one word instead of rewriting them. Compile the spec to
OpenAPI 3.1 or 3.2 with its emitter, `@softistx/typespec` (`@typespec/openapi3`, and a
real `QUERY` in 3.2), then generate the code with
[`@softistx/openapi-codegen`](https://github.com/softistx/nxgt-http/blob/develop/packages/openapi-codegen/README.md).
Each shape here is one the `@nxgt/*` packages already send on the wire.

## Install

A new project needs no install of its own: `tsp init` with the package's
template installs everything ([Start a project](#start-a-project)). For an
existing project, install the library and its peers:

```sh
bun add -d @softistx/typespec @typespec/compiler @typespec/http @typespec/openapi @typespec/openapi3 @softistx/openapi-codegen
```

`@typespec/compiler`, `@typespec/http` and `@typespec/openapi` 1.16 or later
are peer dependencies,
and `typescript` 6 or 7 too, as for every `@nxgt` package.
`@typespec/openapi3` 1.16 or later is an optional peer, loaded only when the
spec is emitted: install it to compile the spec to OpenAPI.
`@softistx/openapi-codegen` generates the code from the document.
The generator's CLI, `nxgt-openapi`, runs on [Bun](https://bun.sh): it needs
`bun` on the PATH, even when called through `npx` or an npm script.
Emit OpenAPI 3.1 or 3.2 in `tspconfig.yaml` with this package's emitter:
`@typespec/openapi3` emits 3.0 by default, and the generator refuses it. Every convention here is compiled
to both in CI, and generates the same code from either.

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

## Usage

### Start a project

`tsp init` with the package's template starts an API project with these
conventions in place. Run it in an empty directory, with
[Bun](https://bun.sh) on the PATH for the generator:

```sh
npx --package=@typespec/compiler tsp init https://unpkg.com/@softistx/typespec/templates/scaffolding.json \
  --template nxgt -y --project-name petstore
npx tsp compile .
npx nxgt-openapi generate
```

It installs the compiler, `@typespec/http`, `@typespec/openapi`,
`@typespec/openapi3`, this package and `@softistx/openapi-codegen`, and writes:

- `tspconfig.yaml`: the linter's recommended rules, and OpenAPI 3.1 written
  to `openapi/openapi.yaml` by the emitter `@softistx/typespec`;
- `main.tsp`: the service in the namespace `Api`, with `@operationIds`, and a
  `Users` resource with a paged, sorted list, `get`, `create`, `update` and
  `delete`, and their error aliases;
- `openapi-codegen.config.ts`: the generator's input, and `src/generated`
  with the Hono routes;
- `README.md`: the `api` and `api:check` scripts to add to `package.json`.

Drop `-y` and its options to be asked instead. The next steps, serving the
routes and renaming the resource, are in
[Getting started](docs/guide/getting-started.md).

### A spec split across files

A spec that grows is split by tag: one file per tag, holding that tag's
models, its interface (routes and errors) and its examples, and a `main.tsp`
that only imports them and declares the service. Each file opens the
service's namespace again:

```text
api/
  main.tsp            imports every file below; declares the service (@service, namespace, @tagMetadata)
  tspconfig.yaml
  shared.tsp          what several tags use: problem and error models, common headers, aliases
  authors.tsp  posts.tsp  comments.tsp
```

A type that one tag uses lives in that tag's file; a type that several tags
use goes to `shared.tsp`, which becomes a `shared/` folder when it grows past
about 250 lines. Create `shared.tsp` (and import it from `main.tsp`) when a
second tag needs a type; the example below has one tag, so it has no
`shared.tsp` yet.

A tag file past about 250 lines becomes a folder named after the tag
(`posts/routes.tsp`, `posts/examples.tsp`, ...), and `shared/` replaces
`shared.tsp` the same way. A model in the service namespace is emitted into
`components.schemas`, so a group of headers that only one tag uses is an
`alias` of a model literal in that tag's file: it spreads like a model and
emits no schema ([Headers](docs/guide/headers.md#a-headers-group-in-a-tag-file)).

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

A gap met in `@softistx/typespec` (a missing decorator, scalar, lint rule or
emitter option) is filed as an issue on
[nxgt-http](https://github.com/softistx/nxgt-http/issues) and fixed here, not
worked around in the application. So is a part an application wrote that
others could reuse.

### Error replies

Import the library where the routes are, and name the errors each operation
can answer:

```tsp
// api/posts.tsp
import "@typespec/http";
import "@softistx/typespec";

using Http;
using Nxgt;

namespace Blog;

@route("/posts")
interface Posts {
  @get getPost(@path postId: string): Post | NotFound | Unauthorized;
  @post createPost(@body post: CreateRequest<Post>): {
    @statusCode _: 201;
    @body post: Post;
  } | BadRequest | Conflict | ErrorResponse<503>;
}
```

```sh
bunx --no-install tsp compile api && bunx nxgt-openapi generate -i openapi/openapi.yaml -o src/generated
```

Every error body has the envelope of `@softistx/openapi-hono`'s own replies, its
400 and its 500, and a handler answers with the same envelope: `status`,
`message`, an i18n key rather than a sentence, and `timestamp`. The generated
types require all three:

```ts
// src/generated/types.ts (excerpt)
export interface NotFoundBody {
	status: 404;
	message: string;
	timestamp: string;
}
```

| Response | Status | Body |
| --- | --- | --- |
| `BadRequest` | 400 | `BadRequestBody`: the envelope, and `issues` when the validators refused the request |
| `Unauthorized` | 401 | `UnauthorizedBody` |
| `Forbidden` | 403 | `ForbiddenBody` |
| `NotFound` | 404 | `NotFoundBody` |
| `Conflict` | 409 | `ConflictBody` |
| `UnprocessableEntity` | 422 | `UnprocessableEntityBody` |
| `TooManyRequests` | 429 | `TooManyRequestsBody`, with the `RateLimit-*` headers and `Retry-After` |
| `InternalServerError` | 500 | `InternalServerErrorBody` |
| `ErrorResponse<Status>` | any | `ErrorBody<Status>` |

The generator also declares the validators' own 400, `ValidationErrorBody`,
on every operation that takes a parameter or a body. With `BadRequest`, a
400 reply is typed `BadRequestBody | ValidationErrorBody`.

Each verb has an alias for the errors it usually answers, so a resource's
operations do not repeat the same unions. Combine them, and add a response
an alias leaves out:

```tsp
@route("/users")
interface Users {
  @get list(...PageParameters): Page<User> | ListErrors;
  @get get(@path id: uuid): User | GetErrors;
  @post create(@body user: CreateRequest<User>): User | CreateErrors | AuthErrors | TooManyRequests;
  @put update(@path id: uuid, @body user: UpdateRequest<User>): User | UpdateErrors;
  @patch patch(@path id: uuid, @body user: PatchRequest<User>): User | UpdateErrors;
  @delete delete(@path id: uuid): NoContentResponse | DeleteErrors;
}
```

An alias is exactly its union, so the OpenAPI it emits is the same as
writing the responses out.

An API whose errors are RFC 9457 problems declares them with `Problem` and
`ProblemResponse<Status>`, served as `application/problem+json`; the
`error-body-shape` rule accepts them, and the nxgt envelope stays the default
([Error replies](docs/guide/errors.md#problem-replies-rfc-9457)):

```tsp
@get get(@path id: uuid): User | NotFoundProblem | AuthProblems;
@put update(@path id: uuid, @body user: User): User | BadRequestProblem | ProblemResponse<422> | UnavailableProblem;
```

### Request bodies

`CreateRequest<T>`, `UpdateRequest<T>` and `PatchRequest<T>` are TypeSpec's own
`Create`, `Update` and `MergePatchUpdate`, named so the generated types and
schemas read `CreatePostRequest`, `UpdatePostRequest` and `PatchPostRequest`:

```tsp
@post createPost(@body post: CreateRequest<Post>): {
  @statusCode _: 201;
  @body post: Post;
} | BadRequest;
@put updatePost(@path postId: uuid, @body post: UpdateRequest<Post>): Post | BadRequest | NotFound;
@patch patchPost(@path postId: uuid, @body post: PatchRequest<Post>): Post | BadRequest | NotFound;
```

A `PUT` body keeps each property as optional as the model declares it; a
`PATCH` body is a JSON Merge Patch, `application/merge-patch+json`, with
every property optional. `Create<Post, "New{name}">` names a body your own
way. See [Request bodies](docs/guide/requests.md).

### Pagination

Spread the query of a page into the operation's parameters, and answer the
page:

```tsp
@route("/posts")
interface Posts {
  @get listPosts(@query status?: PostStatus, ...PageParameters): Page<Post>;
}

@route("/posts/{postId}/comments")
interface Comments {
  @get findPostComments(@path postId: string, ...CursorPageParameters): CursorPage<Comment> | BadRequest | NotFound;
}
```

The shapes are the ones
[`@nxgt/drizzle`](https://www.npmjs.com/package/@nxgt/drizzle) and
[`@nxgt/mongo`](https://www.npmjs.com/package/@nxgt/mongo) return, so a
handler answers their page as it is:

```ts
// src/generated/types.ts (excerpt)
export interface PostPage {
	items: Post[];
	total: number;
	page: number;
	pageSize: number;
	pageCount: number;
}

export interface CommentCursorPage {
	items: Comment[];
	nextCursor: string | null;
}
```

| Query | Default | Checked |
| --- | --- | --- |
| `page` | 1 | an integer, at least 1 |
| `pageSize` | 20 | an integer, at least 1 |
| `after` | none: the first page | a string, the previous page's `nextCursor` |
| `limit` | 20 | an integer, at least 1 |

A `pageSize` or `limit` above the server's maximum is not refused: the
server lowers it, as `@nxgt/drizzle` does. A cursor the server did not write
makes `@nxgt/drizzle` throw `InvalidCursorError`: answer it with the
`BadRequest` declared above
([Serving it](docs/guide/pagination.md#serving-it)).

### Authentication

Name how a request authenticates with `@useAuth`, and the guards' refusals
beside the success:

```tsp
@route("/posts/{postId}/comments/{commentId}")
interface Comments {
  @useAuth(JanusAuth)
  @delete deletePostComment(@path postId: string, @path commentId: string):
    NoContentResponse | AuthenticationRequired | AccessDenied | ErrorWithoutBody<404>;
}
```

`JanusAuth` is every way `@softistx/janus`
reads a session token, and any one of them is enough:

| Scheme | Where the token is |
| --- | --- |
| `BearerAuth` | `Authorization: Bearer <token>` |
| `SessionTokenAuth` | the `X-Session-Token` header |
| `SessionCookieAuth` | the `janus-session` cookie |

The guards of `@softistx/janus-hono`,
`session(auth, { required: true })` and `permission()`, refuse without a body:
`AuthenticationRequired` is their 401 and `AccessDenied` their 403, and
`ErrorWithoutBody<404>` the 404 of `permission()`. A handler's own refusal,
with the envelope, stays `Unauthorized` or `Forbidden`. The generated
`hono.ts` types the guards' replies as `c.body(null, 401)`. More in
[Authentication](docs/guide/auth.md).

### Scalars and columns

Type an id or an address with a scalar, and spread the columns
[`@nxgt/drizzle`](https://www.npmjs.com/package/@nxgt/drizzle) stamps a row
with:

```tsp
import "@softistx/typespec";

using Nxgt;

namespace Blog;

model Post {
  @visibility(Lifecycle.Read) id: uuid;
  title: string;
  contact?: email;
  ...Timestamps;   // createdAt, updatedAt: read-only
  ...Versioned;    // version: read, and sent back in an update
  ...Actors;       // createdBy, updatedBy, deletedBy: read-only
}
```

| Name | Emitted as | Generated | drizzle |
| --- | --- | --- | --- |
| `uuid` | the schema `UUID`, `format: uuid`, a pattern for versions 1–8 | `UUID`, `z.guid().regex(…)` | `id()` |
| `email` | `emailAddress`, the schema `EmailAddress`, `format: email` | `EmailAddress`, `z.string().regex(…)` | |
| `...Timestamps` | `createdAt`, `updatedAt`, read-only | left out of `CreateRequest<T>` and updates | `timestamps()` |
| `...SoftDelete` | `deletedAt: utcDateTime \| null`, read-only | | `softDelete()` |
| `...Versioned` | `version: integer`, read and update | kept in `UpdateRequest<T>` and `PatchRequest<T>` | `version()` |
| `...Actors<Id = uuid>` | `createdBy`, `updatedBy`, `deletedBy`, `Id \| null`, read-only | | `actors()` |

Every scalar of [`@nxgt/graphql-scalars`](https://www.npmjs.com/package/@nxgt/graphql-scalars)
is declared too, as a camelCase scalar (`latitude`, `currency`, `positiveInt`,
`httpUrl`, `ipV4`, `isoDuration`):

```tsp
model Place {
  location: { latitude: latitude; longitude: longitude };
  currency: currency;
  openedOn: date;
  homepage?: httpUrl;
  seats: positiveInt;
}
```

Each is an OpenAPI component named as in GraphQL (`Latitude`, `URL`), with a
`format`, a pattern or bounds approximating the rule, and `x-nxgt-scalar`
naming it. The exact rules (checksums, ISO and IANA lists) are outside the
pattern; [`@softistx/openapi-codegen`](https://github.com/softistx/nxgt-http/blob/develop/packages/openapi-codegen/docs/guide/options.md#scalars)'s
`scalars: 'exact'` checks them with the schemas of `@softistx/zod`. TypeSpec's own `url` takes any scheme; `httpUrl` takes `http:` and
`https:`. Every scalar by category, in
[Scalars](docs/guide/scalars.md); the ids, the addresses and the columns, in
[Scalars and columns](docs/guide/columns.md).

### Headers

Spread the headers of an idempotent write and of a rate limit into an
operation and its replies:

```tsp
@post createPost(...IdempotencyKeyHeader, @body post: CreateRequest<Post>): {
  @statusCode _: 201;
  ...IdempotentReplayedHeader;
  ...RateLimitHeaders;
  @body post: Post;
} | BadRequest | IdempotencyInProgress | IdempotencyKeyReused | TooManyRequests;
```

| Name | Header | Where |
| --- | --- | --- |
| `IdempotencyKeyHeader` | `Idempotency-Key`, 1 to 255 characters, optional | the request: checked |
| `IdempotentReplayedHeader` | `Idempotent-Replayed: true` | a reply that replays an earlier one |
| `RateLimitHeaders` | `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset` | a rate-limited route's replies |
| `RetryAfterHeader` | `Retry-After`, in seconds | a 409 or a 429 |
| `IdempotencyInProgress` | 409, `ConflictBody`, `RateLimit-*`, `Retry-After` | the key's first request still runs |
| `IdempotencyKeyReused` | 422, `UnprocessableEntityBody`, `RateLimit-*` | the key was used with another body |

`TooManyRequests` carries the `RateLimit-*` headers and `Retry-After` too. The
generator checks the request's `Idempotency-Key`; a reply's headers are
documented, not checked. More in [Headers](docs/guide/headers.md).

### Sorting

Spread the sort into a list, beside its filters and its page:

```tsp
model AuthorFilters {
  @query name?: string;
}

@route("/authors")
interface Authors {
  @get listAuthors(
    ...AuthorFilters,
    ...PageParameters,
    ...SortParameters<"name" | "createdAt">,
  ): Page<Author>;
}
```

`orderBy` takes one of the fields named, and `direction` `asc` (the default)
or `desc`, as `@nxgt/drizzle` sorts a page: `?orderBy=email` is a 400. More,
with the handler, in [Sorting](docs/guide/sorting.md).

### Operation ids

TypeSpec names an operation after its interface, `Posts_listPosts`, and the
generator turns that id into the client's method and its types' prefix. Put
`@operationIds` on the service namespace: in an interface, a known verb takes
the interface's resource, and any other name is the id as written:

```tsp
@service(#{ title: "Blog" })
@operationIds
namespace Blog;

@route("/posts")
interface Posts {
  @get list(...PageParameters): Page<Post>;                          // listPosts
  @get @route("/{postId}") get(@path postId: uuid): Post | NotFound; // getPost
  @get @route("/by-slug/{slug}") findBySlug(@path slug: string): Post | NotFound; // findPostBySlug
}

@route("/posts/{postId}/comments")
interface Comments {
  @get findPostComments(@path postId: uuid, ...CursorPageParameters): CursorPage<Comment>; // findPostComments
}
```

| Verbs | Take | In `Users` |
| --- | --- | --- |
| `list`, `read`, `find`, `search`, `query`, `count`, `createMany`, `updateMany`, `deleteMany` | the plural: the interface's name | `listUsers`, `deleteManyUsers` |
| `get`, `create`, `update`, `patch`, `replace`, `upsert`, `delete` | the singular, by a short English rule | `createUser` |
| a verb, then `By…` | the singular before `By`; the plural after a `*Many` verb | `findUserById`, `deleteManyUsersByTeam` |

The singular rule knows `Categories`, `Addresses`, `Statuses` and `People`;
name the others with `@operationIds(#{ singular: "Member" })` on the
interface, and add verbs with `#{ verbs: #{ archive: "singular" } }`. Verbs
carry down: an interface has those of its namespaces, outermost first, then
those of the interfaces it extends, then its own, and the last one wins. An
operation outside an interface keeps its name, even `list`. On an interface,
`@operationIds` names that interface's operations, and those of the
interfaces extending it. An operation's own `@operationId` wins; the others
keep the emitter's names. Two operations of one id in one service are an
error, `duplicate-operation-id`.

A verb also names the method: an operation named after one of the library's
verbs, alone or before `By…`, and sent with another method is a warning,
`verb-method-mismatch`. A read is a `GET`, so a cache or a retry may treat
it as safe:

```tsp
@route("/users")
interface Users {
  @post @route("/search") search(@body criteria: string): User[]; // fine: GET or POST
  @post @route("/find") findById(@body id: uuid): User;             // warning: find is GET or HEAD
}
```

```text
warning @softistx/typespec/verb-method-mismatch: findById is sent with POST, where its verb find is sent with GET or HEAD. Give it that method, or a name that is not a verb.
```

Give it the method, a name that is not a verb, or a
`#suppress "@softistx/typespec/verb-method-mismatch" "<reason>"` line above it.
The verbs `verbs` adds are not checked, nor an operation with its own
`@operationId`. More, with each verb's methods, in
[Operation ids](docs/guide/operation-ids.md).

### A search with a body

`QUERY` is the HTTP method for a safe request with a body, and
`@typespec/http` 1.17 declares none. Mark a `@post` with `@queryMethod`, and
emit OpenAPI 3.2 with the emitter [`@softistx/typespec`](#the-emitter): the
document gets a real `query` operation. Only 3.2 has one, so the mark with
any older version in `openapi-versions`, or with the plain `@typespec/openapi3`
emitter, is an error, not a `POST`: `query-method-needs-openapi-3.2`,
`query-method-needs-nxgt-emitter`.

```tsp
@route("/authors")
interface Authors {
  @post @queryMethod @route("/search")
  search(@body criteria: AuthorCriteria): Page<Author> | BadRequest; // searchAuthors
}
```

`search` and `query` accept a `GET`, a `POST` or a marked `POST` without the
`verb-method-mismatch` warning; `findById` or `create` marked warn, as a
`QUERY` is not their method. The decorator on anything but a `@post` is the
error `query-method-not-post`. When `@typespec/http` declares `QUERY`, the
decorator is what changes, not your spec. More, in
[Operation ids](docs/guide/operation-ids.md#a-query-in-openapi-32) and
[The emitter](docs/guide/emitter.md).

### The emitter

`@softistx/typespec` is also a TypeSpec emitter. It runs `@typespec/openapi3` with
the options and the files you give that one, and in an OpenAPI 3.2 document
moves each `@post` marked `@queryMethod` to a `query` operation, in place and
without `x-nxgt-method`. Without a marked operation its output is
byte-identical to `@typespec/openapi3`'s. With a marked operation and an
older version in `openapi-versions` (unset means 3.0), it reports
`query-method-needs-openapi-3.2` and emits nothing.

```yaml
# api/tspconfig.yaml
emit:
  - '@softistx/typespec'
options:
  '@softistx/typespec':
    openapi-versions: ['3.2.0']   # 3.1.0 is an error beside a @queryMethod
    emitter-output-dir: '{project-root}/../openapi'
    output-file: openapi.yaml
```

`@softistx/openapi-codegen` then generates `method: 'query'`, `@softistx/openapi-hono`
serves `.query(...)`, and the `@softistx/httpyz` client sends `QUERY`. A real
`QUERY` needs a server stack that accepts the method, and a preflight under
CORS: [The emitter](docs/guide/emitter.md#a-query-on-the-wire).

### Linter

Extend the library's ruleset in `tspconfig.yaml`, and `tsp compile` warns
where the spec strays from these conventions. Nothing runs without it:

```yaml
# api/tspconfig.yaml
linter:
  extends:
    - '@softistx/typespec/recommended'
```

| Rule | Warns when | Fix |
| --- | --- | --- |
| `list-returns-page` | an operation named `list`, `search` or `query`, alone or before a capital letter (`listUsers`, not `listing`), answers an array | return `Page<Item>` or `CursorPage<Item>` |
| `service-operation-ids` | a `@service` namespace has no `@operationIds`, on itself or on a namespace around it | mark the namespace with `@operationIds` |
| `error-body-shape` | a reply of status 400 or above, or `default`, has a body without `status`, `message` and `timestamp`, and is not served as `application/problem+json` | declare one of the library's errors, or a body that spreads or extends `ErrorBody<Status>` |

```text
warning @softistx/typespec/list-returns-page: listAll returns an array: return Page<Item> or CursorPage<Item>, which can carry a total or a next cursor.
```

A reply without a body, such as `AuthenticationRequired`, passes
`error-body-shape`, and so does a reply served as `application/problem+json`. Turn a rule off for the spec under `linter: disable:`
with a reason, or for one operation with
`#suppress "@softistx/typespec/<rule>" "<reason>"`. More, with a failing and a
passing example of each rule, in [Linter](docs/guide/linter.md).

### Shared responses, headers and path servers

Three decorators, written by the emitter `@softistx/typespec` (with
`@typespec/openapi3` in `emit` each is `shared-needs-nxgt-emitter`):

```tsp
@sharedResponse @error
model Unauthorized {
  @sharedHeader("NoStore") @header("cache-control") cacheControl: "no-store";
  @statusCode code: 401;
  message: string;
}

@route("/users")
@pathServer("https://users.example.com", "Users")
@get op listUsers(): { @body users: string[] } | Unauthorized;
```

`Unauthorized` is emitted once under `components.responses`, its header once
under `components.headers`, a `$ref` at each use, and `/users` alone gets
`servers`. More, in [The emitter](docs/guide/emitter.md#shared-responses-shared-headers-and-path-servers).

## API

### Decorators

| Decorator | On | What it does |
| --- | --- | --- |
| `@queryMethod` | an operation | marks a `@post` as a `QUERY`: needs the emitter `@softistx/typespec` and OpenAPI 3.2, where the document gets a `query` operation, and is an error otherwise; `@operationIds` checks its verb as a `QUERY`'s |
| `@sharedResponse(name?)` | a response model | emits the response once under `components.responses`, a `$ref` at each use; needs the emitter `@softistx/typespec` |
| `@sharedHeader(name?)` | a `@header` property of a response | emits the header once under `components.headers`, a `$ref` at each use; needs the emitter `@softistx/typespec` |
| `@pathServer(url, description?, parameters?)` | an operation | `servers` on its path item, with `@server`'s variables; the other paths keep the document's; needs the emitter `@softistx/typespec` |
| `@operationIds(options?: OperationIdsOptions)` | a namespace or an interface | makes each operation's id its name, as written, or a known verb with the interface's resource (`list` in `Users` is `listUsers`), in the namespace however deep or in the interface, unless it has an `@operationId` |

`OperationIdsOptions` is `#{ singular?: string, plural?: string, verbs?: Record<"singular" | "plural"> }`:
`singular` and `plural` name an interface's resource, and `verbs` adds or
overrides verbs, on a namespace or an interface.

`@queryMethod` has no options.

### Emitter

| Name | In | What it does |
| --- | --- | --- |
| `@softistx/typespec` | `emit:` in `tspconfig.yaml` | `@typespec/openapi3` with its options and files; each marked `@post` becomes a `query` operation in a 3.2 document, and a marked one with an older version is an error. Needs the optional peer `@typespec/openapi3` |

### Diagnostics

| Code | Reported when |
| --- | --- |
| `duplicate-operation-id` | error: an operation `@operationIds` names has the id of another operation in its service's document |
| `resource-name-on-namespace` | error: `@operationIds` on a namespace is given `singular` or `plural`, which name an interface's resource |
| `duplicate-status-reply` | error: an operation declares a reply without a body and one with a body of one status, which the emitter merges, losing the one without a body |
| `merged-status-reply` | warning: an operation declares two replies with a body of one status code, which the emitter merges under the first one's description |
| `verb-method-mismatch` | warning: an operation `@operationIds` names after one of the library's verbs, in an interface, is sent with a method that verb does not name: `create` with a `GET`, or marked `@queryMethod` |
| `query-method-not-post` | error: an operation marked `@queryMethod` is not a `@post` |
| `query-method-needs-openapi-3.2` | error: the emitter `@softistx/typespec` is asked for a version below 3.2 (or none, which is 3.0) beside a `@queryMethod`; nothing is emitted |
| `query-method-needs-nxgt-emitter` | error: `@typespec/openapi3` is in `emit` beside a `@queryMethod` |
| `shared-component-conflict` | error: two `@sharedResponse` or two `@sharedHeader` of one name differ; the first is the component, the other stays inline |
| `shared-response-merged` | error: operations sharing a route reply one status with different responses, one a `@sharedResponse` |
| `path-server-missing-variable` | error: a `{name}` of a `@pathServer` URL has no property in its parameters |
| `path-server-invalid-variable` | error: a `@pathServer` variable is not a string, a string enum or a union of strings |
| `shared-header-misplaced` | error: `@sharedHeader` on a request header or a body property |
| `invalid-component-name` | error: the name given to `@sharedResponse` or `@sharedHeader` has a character OpenAPI does not allow in a component name |
| `path-server-conflict` | error: two `@pathServer` of one path give one URL a different description or variables |
| `shared-needs-nxgt-emitter` | error: `@typespec/openapi3` is in `emit` beside a `@sharedResponse`, `@sharedHeader` or `@pathServer` |
| `openapi3-missing` | error: the emitter `@softistx/typespec` runs `@typespec/openapi3`, which is not installed |

### Linter rules

In the ruleset `@softistx/typespec/recommended`; each is a warning, and named
`@softistx/typespec/<rule>` in `tspconfig.yaml` and `#suppress`.

| Rule | Reported when |
| --- | --- |
| `list-returns-page` | an operation named `list`, `search` or `query`, alone or before a capital letter, has a success reply whose body is an array |
| `service-operation-ids` | a `@service` namespace is not marked with `@operationIds`, itself or by a namespace around it |
| `error-body-shape` | a reply of status 400 or above, of a range from 400 up, or `default`, has a body that is not a model with `status`, `message` and `timestamp`, unless it is served as `application/problem+json` |

### Models

| Model | What it is |
| --- | --- |
| `ErrorBody<Status>` | `{ status: Status, message: string, timestamp: utcDateTime }` |
| `BadRequestBody` | `ErrorBody<400>` and `issues?: ValidationIssue[]` |
| `UnauthorizedBody` … `InternalServerErrorBody` | `ErrorBody<401>` … `ErrorBody<500>`, one per response above |
| `PageParameters` | the query `page` and `pageSize`, to spread into an operation's parameters |
| `Page<Item>` | `{ items: Item[], total, page, pageSize, pageCount }`, the schema `<Item>Page` |
| `CursorPageParameters` | the query `after` and `limit` |
| `CursorPage<Item>` | `{ items: Item[], nextCursor: string \| null }`, the schema `<Item>CursorPage` |
| `CreateRequest<T>` | `Create<T, "Create{name}Request">`: the body of a create, `CreatePostRequest` |
| `UpdateRequest<T>` | `Update<T, "Update{name}Request">`: the body of a `PUT`, `UpdatePostRequest` |
| `PatchRequest<T>` | `MergePatchUpdate<T, "Patch{name}Request">`: a merge patch, all optional, `PatchPostRequest` |
| `ValidationIssue` | `{ target: ValidationTarget, path: (string \| integer)[], code: string, message: string }` |
| `ValidationTarget` | `"param" \| "query" \| "header" \| "json" \| "form" \| "body" \| "response"` |

### Authentication

| Name | What it is |
| --- | --- |
| `JanusAuth` | `BearerAuth \| SessionTokenAuth \| SessionCookieAuth`, for `@useAuth` |
| `SessionTokenAuth` | an API key in the `X-Session-Token` header |
| `SessionCookieAuth` | an API key in the `janus-session` cookie |

### Scalars and columns

| Name | What it is |
| --- | --- |
| `uuid` | an RFC 9562 UUID, `format: uuid` and a pattern; the schema `UUID` |
| `email` | an alias of `emailAddress`, `format: email` and a pattern; the schema `EmailAddress` |
| `guid`, `uuidV4`, `uuidV7` | a UUID of any shape, of version 4, of version 7; `GUID`, `UUIDv4`, `UUIDv7` |
| `ulid`, `cuid2`, `nanoId`, `ksuid`, `xid`, `objectId`, `isbn`, `semVer` | identifiers by shape: `ULID`, `Cuid2`, `NanoID`, `KSUID`, `XID`, `ObjectID`, `ISBN`, `SemVer` |
| `base64`, `base64Url`, `hexadecimal`, `jwt`, `sha256`, `sha512` | encodings and digests; `base64` has the format `byte` and is generated as `z.base64()` |
| `nonEmptyString`, `emoji` | a string with a visible character; one emoji |
| `positiveInt`, `nonNegativeInt`, `negativeInt`, `nonPositiveInt`, `safeInt`, `port`, `positiveFloat`, `nonNegativeFloat`, `negativeFloat`, `nonPositiveFloat`, `bigInt`, `long` | the numbers: `int32` bounds, JavaScript's safe integers, TCP ports, floats by sign, and 64-bit (`long`, `format: int64`) or larger (`bigInt`) integers as strings |
| `date`, `dateTime`, `time`, `localDateTime`, `localTime`, `isoDuration`, `utcOffset`, `timeZone`, `timestamp` | dates, times and durations as RFC 3339 and ISO 8601 write them |
| `latitude`, `longitude` | decimal degrees, as numbers |
| `hexColorCode`, `rgb`, `rgba`, `hsl`, `hsla` | CSS colors |
| `emailAddress`, `hostname`, `httpUrl`, `ipV4`, `ipV6`, `ip`, `cidrV4`, `cidrV6`, `mac`, `phoneNumber` | addresses; `httpUrl` is named so because `url` is TypeSpec's |
| `countryCode`, `locale`, `currency`, `iban` | ISO and BCP 47 codes, by shape |
| `Timestamps` | `createdAt`, `updatedAt: utcDateTime`, read-only |
| `SoftDelete` | `deletedAt: utcDateTime \| null`, read-only |
| `Versioned` | `version: integer`, read and update |
| `Actors<Id = uuid>` | `createdBy`, `updatedBy`, `deletedBy: Id \| null`, read-only |

### Headers

| Model | What it is |
| --- | --- |
| `IdempotencyKeyHeader` | `Idempotency-Key`, 1 to 255 characters, optional: to spread into parameters |
| `IdempotentReplayedHeader` | `Idempotent-Replayed: "true"`, optional: to spread into a reply |
| `RateLimitHeaders` | `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`, integers, optional |
| `RetryAfterHeader` | `Retry-After`, seconds, optional |
| `NoStoreHeader` | `Cache-Control: no-store` (`Fixed<"no-store">`, a shared header `NoStore`), optional |

### Helpers

| Name | What it is |
| --- | --- |
| `Fixed<V>` | a string that is always `V`: `const: V`, inlined where used |
| `WithExample<V>` | a string with the example `V`, inlined where used |
| `NoStoreProblem<Status, Body = Problem>` | an `@error` problem reply with `Cache-Control: no-store`; `model X is NoStoreProblem<403>` names and shares it |

A headers group private to one tag is an `alias` of a model literal in the
tag's file, which emits no schema ([Headers](docs/guide/headers.md#a-headers-group-in-a-tag-file)).

### Sorting

| Model | What it is |
| --- | --- |
| `SortParameters<Field>` | the query `orderBy?: Field` and `direction?: "asc" \| "desc" = "asc"` |

### Responses

`AuthenticationRequired` (401) and `AccessDenied` (403), without a body, and
`ErrorWithoutBody<Status>` for any other status without a body.
`IdempotencyInProgress` (409) and `IdempotencyKeyReused` (422), with the
envelope and the rate limit's headers.

`BadRequest`, `Unauthorized`, `Forbidden`, `NotFound`, `Conflict`,
`UnprocessableEntity`, `TooManyRequests`, `InternalServerError`, each an
`@error` model with its `@statusCode` and body, and
`ErrorResponse<Status>` for any other status.

| Alias | What it is |
| --- | --- |
| `ListErrors` | `BadRequest` |
| `GetErrors` | `NotFound` |
| `CreateErrors` | `BadRequest \| Conflict` |
| `UpdateErrors` | `BadRequest \| NotFound \| Conflict` |
| `DeleteErrors` | `NotFound` |
| `AuthErrors` | `Unauthorized \| Forbidden`, with the envelope; a route that answers without a body declares `AuthenticationRequired \| AccessDenied` instead |

RFC 9457 problems, served as `application/problem+json`: `Problem` (open to
extension members), `ProblemResponse<Status, Body = Problem>`,
`BadRequestProblem`, `UnauthorizedProblem<Body, Challenge>` (with `WWW-Authenticate`, fixed to a
scheme with `Fixed<"Bearer">`),
`ForbiddenProblem`, `NotFoundProblem`, `ConflictProblem`,
`UnprocessableProblem`, `UnavailableProblem` (503, with `Retry-After`) and
`AuthProblems` (401 and 403).

## Traps

- **`nxgt-openapi` fails with `env: 'bun': No such file or directory`**
  without Bun on the PATH: install it, `curl -fsSL https://bun.sh/install | bash`
  ([troubleshooting](docs/troubleshooting.md#env-bun-no-such-file-or-directory)).
- **Do not declare a schema named `ValidationErrorBody`.** The generator
  declares it itself, and two schemas of that name fail with
  `name_collision`. `BadRequestBody` carries the `issues` instead.
- **`ErrorResponse<503>`'s body is emitted inline**, and generated as
  `<Operation>503Response`. For a named schema, name the body and the
  response:

  ```tsp
  model ServiceUnavailableBody is ErrorBody<503>;

  @error
  model ServiceUnavailable {
    @statusCode _: 503;
    @body body: ServiceUnavailableBody;
  }
  ```
- **One status, one reply.** `@typespec/openapi3` merges two replies of one
  status into one. With `AuthenticationRequired` and `Unauthorized`, the 401
  keeps the envelope and the reply without a body is lost: the library
  refuses it, `duplicate-status-reply`. With `Conflict` (which
  `CreateErrors` and `UpdateErrors` hold) beside
  `IdempotencyInProgress`, or `UnprocessableEntity` beside
  `IdempotencyKeyReused`, both bodies stay, under the first reply's
  description: the library warns, `merged-status-reply`. Declare the one the
  route sends; for the idempotent write, the `message` key tells them apart.
  Two plain bodies, `Post | Draft`, bodies of different content types, and
  two `@error` models without a `@statusCode` pass
  ([troubleshooting](docs/troubleshooting.md)).
- **An operation named exactly a verb, or a verb followed by `By…`,
  changes id on upgrade.** Before 0.5.0, `list` in a marked `Users` was
  `list` and `findById` was `findById`; they are now `listUsers` and
  `findUserById`, and the generated client's methods follow. A `list`
  beside a `listUsers` now collides with it. Keep the old id with its own
  `@operationId` (from `@typespec/openapi`):

  ```tsp
  @get @operationId("list") list(): User[];
  ```

  Since 0.6.0, `query` is a verb too: `query` in `Users` was `query` and is
  now `queryUsers`, and `queryByTeam` is `queryUserByTeam`.
  `@operationId("query")` keeps the old one. A verb sent with a method it
  does not name is now a warning, which fails a build run with
  `--warn-as-error`.
- **Both versions at once write two folders.** With
  `openapi-versions: ['3.1.0', '3.2.0']`, the emitter writes
  `3.1.0/openapi.yaml` and `3.2.0/openapi.yaml`: point the generator's input
  at one of them.
- **The library's schema names are global.** `BadRequestBody` …
  `InternalServerErrorBody`, `ValidationIssue`, `ValidationTarget`, the scalars' components
  (`UUID`, `EmailAddress`, `Latitude`, …), and each `<Item>Page` and `<Item>CursorPage` are emitted under
  those names, without a namespace, once the spec uses them. A model of the
  same name in your spec then fails with `duplicate-type-name`
  ([troubleshooting](docs/troubleshooting.md)).

## Documentation

- [Getting started](docs/guide/getting-started.md): the `tsp init`
  template, the files it writes, and the steps from the spec to a Hono route;
- [The emitter](docs/guide/emitter.md): `@softistx/typespec` in `tspconfig.yaml`,
  a `@queryMethod` as a real `QUERY` in OpenAPI 3.2, and what that needs;
  shared responses and headers under `components`, and `servers` on a path;
- [Error replies](docs/guide/errors.md): the envelope, each response, the
  aliases by verb, and what the generator makes of them;
- [Pagination](docs/guide/pagination.md): offset and cursor pages, and
  what a handler answers;
- [Authentication](docs/guide/auth.md): `JanusAuth`, and the guards'
  replies without a body;
- [Scalars](docs/guide/scalars.md): every scalar of `@nxgt/graphql-scalars`
  by category, with what each takes and what its pattern leaves out;
- [Scalars and columns](docs/guide/columns.md): `uuid`, `email`, and the
  columns `@nxgt/drizzle` stamps;
- [Headers](docs/guide/headers.md): `Idempotency-Key`, the rate limit,
  `Retry-After`, `no-store`, a headers group in a tag file, `Fixed` and
  `WithExample`;
- [Sorting](docs/guide/sorting.md): `orderBy` and `direction` beside a
  list's filters, and the `@nxgt/drizzle` call they map to;
- [Request bodies](docs/guide/requests.md): `CreateRequest`, `UpdateRequest`
  and `PatchRequest`, and naming your own;
- [Operation ids](docs/guide/operation-ids.md): `@operationIds`, each
  operation named as written or a verb with its resource, the method each
  verb is sent with, `@queryMethod`, the options, and the ids it refuses;
- [Linter](docs/guide/linter.md): the ruleset `@softistx/typespec/recommended`,
  each rule with a failing and a passing spec, and how to turn one off;
- [troubleshooting](docs/troubleshooting.md);
- [the roadmap](docs/roadmap.md): what is coming.

## License

MIT
