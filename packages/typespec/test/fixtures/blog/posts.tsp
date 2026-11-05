import "@typespec/http";
import "@softistx/typespec";

using Http;
using Nxgt;

namespace Blog;

/** Where a post stands. */
enum PostStatus {
  draft,
  published,
  archived,
}

/** An article, by one author. */
model Post {
  @visibility(Lifecycle.Read)
  id: uuid;

  authorId: uuid;

  @minLength(1)
  @maxLength(200)
  title: string;

  body: string;
  status: PostStatus;
  tags?: string[];

  @visibility(Lifecycle.Read)
  publishedAt: utcDateTime | null;

  ...Timestamps;
  ...Versioned;
  ...Actors;
}

@route("/posts")
@tag("Posts")
interface Posts {
  @get listPosts(
    @query status?: PostStatus,
    @query authorId?: uuid,
    ...PageParameters,
  ): Page<Post>;
  @get getPost(@path postId: uuid): Post | NotFound;
  // session({ required: true }) refuses a missing session; the handler, a user
  // who may not write, with the envelope.
  @useAuth(JanusAuth)
  @post createPost(...IdempotencyKeyHeader, @body post: CreateRequest<Post>): {
    @statusCode _: 201;
    ...IdempotentReplayedHeader;
    ...RateLimitHeaders;
    @body post: Post;
  } | BadRequest | AuthenticationRequired | Forbidden | IdempotencyInProgress | IdempotencyKeyReused | TooManyRequests;
  @put updatePost(
    @path postId: uuid,
    @body post: UpdateRequest<Post>,
  ): Post | BadRequest | NotFound | Conflict;
  @patch patchPost(
    @path postId: uuid,
    @body post: PatchRequest<Post>,
  ): Post | BadRequest | NotFound | Conflict;
  @delete deletePost(@path postId: uuid): NoContentResponse | NotFound | Forbidden;
}
