import "../dist/index.js";

using TypeSpec.Reflection;

namespace Nxgt;

/**
 * Emits a response model once, under `components.responses`, with a `$ref`
 * at each operation that returns it, instead of a full copy at each. The
 * name is the model's unless one is given. Two shared responses of one name
 * that differ are the error `shared-component-conflict`. Only
 * `@nxgt/typespec` writes it: `@typespec/openapi3` would write the copies.
 *
 * @example
 * ```typespec
 * @sharedResponse
 * @error model Unauthorized { @statusCode code: 401; message: string; }
 * ```
 */
extern dec sharedResponse(target: Model, name?: valueof string);

/**
 * Emits a response header once, under `components.headers`, with a `$ref`
 * at each response that carries it. The name is the property's unless one is
 * given. For a response header only; a request header is a parameter.
 *
 * @example
 * ```typespec
 * model NoStore {
 *   @sharedHeader("NoStore") @header("cache-control") cacheControl: "no-store";
 * }
 * ```
 */
extern dec sharedHeader(target: ModelProperty, name?: valueof string);

/**
 * Puts `servers` on the path item of the operation: the other paths keep the
 * document's. Repeated on the operations of one path, the servers add up.
 *
 * @param url The server's URL.
 * @param description What the server is.
 *
 * @example
 * ```typespec
 * @route("/files") @pathServer("https://files.example.com", "Files")
 * @get op listFiles(): string[];
 * ```
 */
extern dec pathServer(
  target: Operation,
  url: valueof string,
  description?: valueof string
);
