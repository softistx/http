---
"@nxgt/typespec": minor
---

Support RFC 9457 problem replies: `Problem` (open to extension members), `ProblemResponse<Status, Body>` served as `application/problem+json`, and `BadRequestProblem`, `UnauthorizedProblem` (with `WWW-Authenticate`), `ForbiddenProblem`, `NotFoundProblem`, `ConflictProblem`, `UnprocessableProblem`, `UnavailableProblem` (with `Retry-After`) and `AuthProblems`. The `error-body-shape` rule accepts a reply served as `application/problem+json`, so no suppression is needed; its message now names them. The nxgt envelope stays the default. [#174](https://github.com/softistx/nxgt-http/issues/174)
