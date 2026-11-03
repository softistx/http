import "@typespec/http";
import "@nxgt/typespec";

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

/** The old envelope still works beside problems. */
@route("/legacy/{id}")
interface Legacy {
  @get read(@path id: string): Article | NotFound;
}
