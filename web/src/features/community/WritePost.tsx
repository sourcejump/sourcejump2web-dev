// The writing page's gate: the form for players who may post (or change this post), a reason otherwise.
import { notFound } from "next/navigation";
import { api } from "@/api/client";
import { signedInPlayer } from "@/features/auth/signedInPlayer";
import { Card } from "@/ui/Card";
import { BackToCommunity } from "./PostContent";
import { PostForm } from "./PostForm";
import { canChange, canPost } from "./posts";

/** Without `path`, a new post; with it, editing that post. */
export async function WritePost({ path }: { path?: string }) {
  const [me, result] = await Promise.all([
    signedInPlayer(),
    path
      ? api
          .GET("/v1/posts/{post}", { params: { path: { post: path } } })
          .catch(() => undefined)
      : undefined,
  ]);
  if (path && result?.response.status === 404) notFound();
  const post = result?.data;
  if (path && !post) {
    return (
      <WriteUnavailable editing>
        {"This post couldn't be loaded. Try again in a moment."}
      </WriteUnavailable>
    );
  }
  if (!me) {
    return (
      <WriteUnavailable editing={!!path}>
        Sign in with Steam to write posts.
      </WriteUnavailable>
    );
  }
  const allowed = post ? canChange(me, post) : canPost(me);
  if (!allowed) {
    return (
      <WriteUnavailable editing={!!path}>
        {post
          ? "Only this post's author or staff can change it."
          : "Posting is open to players staff have allowed to post."}
      </WriteUnavailable>
    );
  }
  return (
    <PostForm
      post={post}
      asStaff={!!post && post.author.steamid64 !== me.steamid64}
    />
  );
}

function WriteUnavailable({
  editing,
  children,
}: {
  editing: boolean;
  children: string;
}) {
  return (
    <div className="flex flex-col gap-4">
      <BackToCommunity />
      <h1 className="font-display text-3xl font-bold">
        {editing ? "Edit post" : "New post"}
      </h1>
      <Card className="text-text-muted self-start">{children}</Card>
    </div>
  );
}
