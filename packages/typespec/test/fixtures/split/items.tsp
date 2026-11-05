// One tag's file: it reopens the service namespace and holds its own headers
// group, which an alias keeps out of `components.schemas`.
import "@typespec/http";
import "@softistx/typespec";

using Http;
using Nxgt;

namespace SplitFixture;

model Item {
  name: string;
}

/** What a download carries: an alias of a model literal is spread, never emitted. */
alias ItemHeaders = {
  /** The version of the item. */
  @header("ETag") etag: WithExample<"\"v1\"">;

  /** Never `private`. */
  @sharedHeader("NosniffGuard")
  @header("X-Content-Type-Options")
  contentTypeOptions?: Fixed<"nosniff">;
};

/** The same refusal, shared as one component. */
@sharedResponse("Forbidden")
model ForbiddenNoStore is NoStoreProblem<403>;

@route("/items")
interface Items {
  @get get(): {
    ...ItemHeaders;
    @body body: Item;
  } | NoStoreProblem<401> | ForbiddenNoStore;
  @delete remove(): NoContentResponse | ForbiddenNoStore;
}
