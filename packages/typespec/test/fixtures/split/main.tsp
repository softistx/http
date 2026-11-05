// The service: it only imports the tag files and declares the namespace.
import "@typespec/http";
import "@softistx/typespec";
import "./items.tsp";

using Http;

@service(#{ title: "Split" })
namespace SplitFixture;
