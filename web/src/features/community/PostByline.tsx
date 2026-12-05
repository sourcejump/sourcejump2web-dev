// Who wrote a post and when, under its title.
import type { Schemas } from "@/api/client";
import { formatDate } from "@/features/runs/time";
import { Avatar } from "@/ui/Avatar";
import { Link } from "@/ui/Link";

export function PostByline({
  post,
  preview = false,
}: {
  post: Schemas["PostSummary"];
  preview?: boolean;
}) {
  const edited = post.updated_at.slice(0, 10) !== post.created_at.slice(0, 10);
  const author = (
    <>
      <Avatar
        name={post.author.name}
        src={post.author.avatar_url ?? undefined}
        size="sm"
      />
      <span className="wrap-anywhere">{post.author.name}</span>
    </>
  );
  return (
    <span className="text-text-muted flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      {preview ? (
        <span className="text-text flex items-center gap-2">{author}</span>
      ) : (
        <Link
          href={`/players/${post.author.steamid64}`}
          className="text-text hover:text-accent relative z-10 flex items-center gap-2"
        >
          {author}
        </Link>
      )}
      <span aria-hidden>·</span>
      <time dateTime={post.created_at}>{formatDate(post.created_at)}</time>
      {edited && (
        <span className="text-text-subtle">
          (edited{" "}
          <time dateTime={post.updated_at}>{formatDate(post.updated_at)}</time>)
        </span>
      )}
    </span>
  );
}
