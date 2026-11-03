---
"@nxgt/typespec": minor
---

Add `Fixed<V>` and `WithExample<V>` (string helpers inlined where they are used), `NoStoreHeader` (`Cache-Control: no-store`) and `NoStoreProblem<Status, Body>` (a problem reply that carries it). Document how a spec split by tag keeps a headers group in its tag file without a schema: an `alias` of a model literal. [#175](https://github.com/softistx/nxgt-http/issues/175)
