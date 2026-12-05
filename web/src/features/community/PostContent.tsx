// A post's title, author, video link and text, as its page shows them: for everyone on a published post's
// page, and for staff on a removed one.
import { ArrowLeft, FileText, Play } from "lucide-react";
import type { Schemas } from "@/api/client";
import { Link } from "@/ui/Link";
import { Prose } from "@/ui/Prose";
import { PostByline } from "./PostByline";
import { communityHref } from "./posts";
import { WatchOnYouTube } from "./WatchOnYouTube";

export function PostContent({
  post,
  preview = false,
}: {
  post: Schemas["Post"];
  preview?: boolean;
}) {
  const Icon = post.kind === "video" ? Play : FileText;
  return (
    <div className="border-border bg-surface overflow-hidden rounded-xl border">
      <header className="flex flex-col gap-3 px-4 py-5 sm:px-7 sm:py-6">
        <div className="text-text-muted flex items-center justify-between gap-3 text-xs font-medium">
          <span className="flex items-center gap-1.5">
            <Icon aria-hidden className="text-accent size-3.5" />
            {post.kind === "video" ? "Video" : "Article"}
          </span>
          {preview && <span>Sample post</span>}
        </div>
        <h1 className="font-display text-2xl font-bold wrap-anywhere sm:text-3xl">
          {post.title}
        </h1>
        <PostByline post={post} preview={preview} />
      </header>
      {(post.video_url || post.body_html) && (
        <div className="border-border flex min-w-0 flex-col gap-5 border-t px-4 py-5 sm:px-7 sm:py-6">
          {post.video_url && <WatchOnYouTube href={post.video_url} poster />}
          {post.body_html && (
            <Prose html={post.body_html} className="wrap-anywhere" />
          )}
        </div>
      )}
    </div>
  );
}

export function BackToCommunity({ preview = false }: { preview?: boolean }) {
  return (
    <Link
      href={communityHref({ preview })}
      className="text-text-muted hover:text-accent flex min-h-8 items-center gap-2 self-start text-sm transition-colors duration-(--duration-fast)"
    >
      <ArrowLeft aria-hidden className="size-3.5" />
      Community
    </Link>
  );
}
