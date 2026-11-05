import "@typespec/http";
import "@softistx/typespec";

using Http;
using Nxgt;

namespace Blog;

/** A reply to a post. */
model Comment {
  @visibility(Lifecycle.Read)
  id: uuid;

  @visibility(Lifecycle.Read)
  postId: uuid;

  authorId: uuid;

  @minLength(1)
  @maxLength(2000)
  body: string;

  ...Timestamps;
  ...SoftDelete;
}

/** Comments live under their post. */
@route("/posts/{postId}/comments")
@tag("Comments")
interface Comments {
  @get findPostComments(
    @path postId: uuid,
    ...CursorPageParameters,
  ): CursorPage<Comment> | BadRequest | NotFound;
  @post createPostComment(
    @path postId: uuid,
    @body comment: CreateRequest<Comment>,
  ): {
    @statusCode _: 201;
    @body comment: Comment;
  } | BadRequest | NotFound | TooManyRequests;
  // permission() answers each refusal without a body.
  @useAuth(JanusAuth)
  @delete deletePostComment(
    @path postId: uuid,
    @path commentId: uuid,
  ): NoContentResponse | AuthenticationRequired | AccessDenied | ErrorWithoutBody<404>;
}
