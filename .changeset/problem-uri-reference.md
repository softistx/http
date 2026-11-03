---
"@nxgt/typespec": patch
"@nxgt/openapi-codegen": patch
---

Fix the RFC 9457 problems: `Problem.type` and `Problem.instance` are URI references, emitted as `format: uri-reference` instead of `uri`, so a relative `instance` such as `/items/1` validates in a generated Zod client; `ProblemResponse` and `NoStoreProblem` no longer copy their doc comment into the description of every reply that uses them; `UnauthorizedProblem` and `UnavailableProblem` take a body, `UnauthorizedProblem<Body = Problem>`. The code generator checks `format: uri-reference` as a plain string, with no `unknown_format` warning. [#180](https://github.com/softistx/nxgt-http/issues/180)
