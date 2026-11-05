// `singular` names an interface's resource: a namespace has none.
import "@typespec/http";
import "@softistx/typespec";

using Http;
using Nxgt;

@service
@operationIds(#{ singular: "User" })
namespace Shop;
