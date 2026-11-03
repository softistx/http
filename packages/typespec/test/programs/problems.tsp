// RFC 9457 problem replies, which the recommended rules accept beside the
// nxgt envelope.
import "@typespec/http";
import "@nxgt/typespec";

using Http;
using Nxgt;

@service
@operationIds
namespace Shop {
  model User {
    id: uuid;
  }

  model CodedProblem extends Problem {
    code: string;
  }

  /** The author's own problem model, served as problem+json. */
  @error
  model Teapot {
    @statusCode _: 418;
    @header contentType: "application/problem+json";
    @body body: { title: string; status: int32 };
  }

  @route("/users")
  interface Users {
    @get get(@path id: uuid): User | NotFoundProblem | AuthProblems | UnavailableProblem;
    @post create(@body user: User): User | BadRequestProblem | ConflictProblem | ProblemResponse<422, CodedProblem> | Teapot;
    @delete remove(@path id: uuid): NoContentResponse | ProblemResponse<500> | NotFound;
  }
}
