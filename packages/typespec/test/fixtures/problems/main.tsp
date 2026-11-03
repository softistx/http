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

@route("/articles/{id}")
interface Articles {
  @get read(@path id: string): Article | NotFoundProblem | AuthProblems;
  @put update(@path id: string, @body article: Article): Article | BadRequestProblem | ConflictProblem | UnavailableProblem | ProblemResponse<422, CodedProblem>;
}

/** The old envelope still works beside problems. */
@route("/legacy/{id}")
interface Legacy {
  @get read(@path id: string): Article | NotFound;
}
