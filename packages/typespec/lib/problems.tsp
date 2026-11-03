import "@typespec/http";
import "@typespec/openapi";

using Http;
using TypeSpec.OpenAPI;

namespace Nxgt;

/**
 * An RFC 9457 problem: the body of an error reply served as
 * `application/problem+json`. It is open: a problem may carry extension
 * members, such as a `code`, which a model extending it declares.
 *
 * ```tsp
 * model ValidationProblem extends Problem {
 *   code: string;
 * }
 * ```
 */
@friendlyName("Problem")
model Problem {
  /**
   * A URI reference naming the kind of problem; `about:blank` when absent.
   * Absolute or relative (RFC 3986, section 4.1), so `format: uri-reference`,
   * not `uri`.
   */
  @format("uri-reference")
  type?: string;

  /** A short, human-readable summary of the kind of problem. */
  title?: string;

  /** The reply's status, repeated in the body. */
  status: int32;

  /** A human-readable explanation of this occurrence. */
  detail?: string;

  /**
   * A URI reference naming this occurrence, such as `/items/1`: absolute or
   * relative, so `format: uri-reference`, not `uri`.
   */
  @format("uri-reference")
  instance?: string;

  ...Record<unknown>;
}

// Any error reply served as a problem, `application/problem+json`, with the
// body `Problem`; pass another body with the second argument. A `//` comment,
// as a doc comment would become the description of every reply that uses it.
@error
model ProblemResponse<Status extends int32, Body extends {} = Problem> {
  @statusCode _: Status;
  @header contentType: "application/problem+json";
  @body body: Body;
}

/** The request is refused, as a problem. */
alias BadRequestProblem = ProblemResponse<400>;

/**
 * No credentials, or invalid ones, as a problem. The reply names how to
 * authenticate in `WWW-Authenticate`.
 */
@error
model UnauthorizedProblem<Body extends {} = Problem, Challenge extends string = string> {
  @statusCode _: 401;
  @header("WWW-Authenticate") wwwAuthenticate: Challenge;
  @header contentType: "application/problem+json";
  @body body: Body;
}

/** Authenticated, but not allowed, as a problem. */
alias ForbiddenProblem = ProblemResponse<403>;

/** Nothing is there, as a problem. */
alias NotFoundProblem = ProblemResponse<404>;

/** The request conflicts with the resource's state, as a problem. */
alias ConflictProblem = ProblemResponse<409>;

/** Well-formed, but not something the server can act on, as a problem. */
alias UnprocessableProblem = ProblemResponse<422>;

/** The server is not ready, as a problem. Retry after `Retry-After`. */
@error
model UnavailableProblem<Body extends {} = Problem> {
  @statusCode _: 503;
  ...RetryAfterHeader;
  @header contentType: "application/problem+json";
  @body body: Body;
}

/** The errors of an operation behind authentication, as problems. */
alias AuthProblems = UnauthorizedProblem | ForbiddenProblem;

// To name and share the reply, extend it (`model ... is` keeps `@error` and the
// headers): `@sharedResponse("Forbidden") model ForbiddenNoStore is NoStoreProblem<403>;`
// To add a header (`WWW-Authenticate`, `Retry-After`), spread `NoStoreHeader`
// into your own model instead.

// A problem reply no cache may keep: `Cache-Control: no-store` and an
// `application/problem+json` body, `Problem` unless given. A `//` comment, so
// it is not the description of every reply that uses it.
@error
model NoStoreProblem<Status extends int32, Body extends {} = Problem> {
  @statusCode _: Status;
  ...NoStoreHeader;
  @header contentType: "application/problem+json";
  @body body: Body;
}
