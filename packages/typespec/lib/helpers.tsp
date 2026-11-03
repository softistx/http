import "@typespec/openapi";

using TypeSpec.OpenAPI;

namespace Nxgt;

/**
 * A string that is always `V`. Emitted as `const: V` and inlined where it is
 * used (a template instance is), so a header or a field says its value in
 * place and a generated check refuses any other.
 *
 * ```tsp
 * @header("X-Content-Type-Options") contentTypeOptions?: Fixed<"nosniff">;
 * ```
 */
@extension("const", V)
scalar Fixed<V extends valueof string> extends string;

/**
 * A string with an example `V`, inlined where it is used (a template
 * instance is), where a named scalar would be a component.
 *
 * ```tsp
 * @header("Retry-After") retryAfter?: WithExample<"120">;
 * ```
 */
@extension("example", V)
scalar WithExample<V extends valueof string> extends string;
