// @sharedResponse and @sharedHeader emit a response and a header once, under
// components.responses and components.headers, with a $ref at each use;
// @pathServer puts `servers` on one path item. /plain uses none of them.
import "@typespec/http";
import "@nxgt/typespec";

using Http;
using Nxgt;

@service(#{ title: "Components" })
@server("https://api.example.com", "Main")
namespace Components;

model NoStore {
  @sharedHeader("NoStore")
  @header("cache-control")
  cacheControl: "no-store";
}

@sharedResponse
@error
model Unauthorized {
  ...NoStore;
  @statusCode code: 401;
  message: string;
}

@route("/items") @get op listItems(): { @body items: string[] } | Unauthorized;

@route("/users")
@pathServer("https://users.example.com", "Users")
@get op listUsers(): { @body users: string[] } | Unauthorized;

@route("/users")
@post op createUser(@body name: string): { @statusCode code: 201 } | Unauthorized;

@route("/plain")
@get op plain(
  @sharedHeader @header("x-trace") trace?: string,
): { @body names: string[] };
