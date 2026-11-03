// A blog API split by tag, as a spec grows: one file per tag with its models
// and its interface, and this file, which only assembles them.
// @operationIds on the namespace: each operation's id is its name.
import "@typespec/http";
import "@nxgt/typespec";
import "./authors.tsp";
import "./posts.tsp";
import "./comments.tsp";

using Http;
using Nxgt;

@service(#{ title: "Blog" })
@server("https://api.example.com", "Production")
@operationIds
namespace Blog;
