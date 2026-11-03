---
'@nxgt/typespec': minor
---

`UnauthorizedProblem` takes a second argument, `Challenge`, which fixes the `WWW-Authenticate` header when it is `Fixed<"...">` (`UnauthorizedProblem<ApiProblem, Fixed<"Bearer">>` emits `const: Bearer`). Without it the header stays a plain string. The errors guide also says to name an extended problem model differently from `Problem`.
