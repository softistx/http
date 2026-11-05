import "@typespec/http";
import "@softistx/typespec";

using Http;
using Nxgt;

@service(#{ title: "Problems" })
namespace ProblemsFixture;

model Article {
  id: string;
  title: string;
}

/** A problem with an extension member. */
model CodedProblem extends Problem {
  code: string;
}

/** A problem body of the fixture's own. */
model TaggedProblem extends Problem {
  tag: string;
}

@route("/articles/{id}")
interface Articles {
  @get read(@path id: string): Article | NotFoundProblem | AuthProblems;
  @put update(@path id: string, @body article: Article): Article | BadRequestProblem | ConflictProblem | UnavailableProblem | ProblemResponse<422, CodedProblem>;
}

/** The 401 and 503 aliases with a body of their own. */
@route("/tagged")
interface Tagged {
  @get read(): Article | UnauthorizedProblem<TaggedProblem> | UnavailableProblem<TaggedProblem>;
}

/** A problem model of the spec's own, named apart from the library's `Problem`. */
model ApiProblem extends Problem {
  hint?: string;
}

/** The 401 with its challenge fixed to a scheme, `Fixed` emitting a `const`. */
@route("/bearer")
interface Bearer {
  @get read(): Article | UnauthorizedProblem<ApiProblem, Fixed<"Bearer">>;
}

/** The old envelope still works beside problems. */
@route("/legacy/{id}")
interface Legacy {
  @get read(@path id: string): Article | NotFound;
}
