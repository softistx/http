---
'@nxgt/typespec': minor
---

`@sharedResponse`, `@sharedHeader` and `@pathServer`: the emitter writes a response once under `components.responses`, a response header once under `components.headers`, a `$ref` at each use, and `servers` on one path item, from the spec alone. Output is unchanged for a spec that uses none of them.
