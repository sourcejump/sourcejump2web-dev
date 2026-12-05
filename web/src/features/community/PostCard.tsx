import { FileText, Play } from "lucide-react";
import type { ReactNode } from "react";
import type { Schemas } from "@/api/client";
import { classNames } from "@/ui/classNames";
import { Link } from "@/ui/Link";
import { PostByline } from "./PostByline";
import { postHref } from "./posts";
import { VideoPoster } from "./VideoPoster";
import { WatchOnYouTube } from "./WatchOnYouTube";

export function PostCard({
  post,
  lead,
  preview,
  removal,
}: {
  post: Schemas["PostSummary"];
  lead: boolean;
  preview: boolean;
  removal?: ReactNode;
}) {
  const Icon = post.kind === "video" ? Play : FileText;
  const video = post.video_url;
  return (
    <article
      className={classNames(
        "group/post border-border bg-surface hover:border-border-strong relative flex h-full flex-col overflow-hidden rounded-xl border transition-colors duration-(--duration-fast)",
        removal != null && "border-dashed",
      )}
    >
      <div
        className={classNames(
          "flex grow",
          lead ? "flex-col md:flex-row" : "items-start",
          removal != null && "opacity-50",
        )}
      >
        <div
          className={classNames(
            "flex min-w-0 grow flex-col gap-3 self-stretch",
            lead ? "p-4 sm:p-6" : "p-4",
          )}
        >
          <p className="text-text-muted flex items-center gap-1.5 text-xs font-medium">
            <Icon aria-hidden className="text-accent size-3.5" />
            {post.kind === "video" ? "Video" : "Article"}
            {removal != null && (
              <span className="text-danger ml-1">Removed</span>
            )}
          </p>
          <h2
            className={classNames(
              "font-display font-bold wrap-anywhere",
              lead ? "text-xl sm:text-2xl" : "text-base",
            )}
          >
            <Link
              href={postHref(post, preview)}
              className="group-hover/post:text-accent-hover focus-visible:text-accent-hover focus-visible:after:ring-accent transition-colors duration-(--duration-fast) after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset"
            >
              {post.title}
            </Link>
          </h2>
          {post.excerpt && (
            <p
              className={classNames(
                "text-text-muted max-w-prose text-sm leading-relaxed wrap-anywhere",
                lead ? "line-clamp-3" : "line-clamp-2",
              )}
            >
              {post.excerpt}
            </p>
          )}
          <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2">
            <PostByline post={post} preview={preview} />
            {video && removal == null && <WatchOnYouTube href={video} />}
          </div>
        </div>
        {video && (
          <div
            className={classNames(
              "min-w-0 shrink-0",
              lead
                ? "border-border order-first border-b md:order-last md:w-1/2 md:border-b-0 md:border-l"
                : "border-border mt-4 mr-4 hidden w-24 overflow-hidden rounded-md border sm:block xl:w-28",
            )}
          >
            <VideoPoster key={video} href={video} priority={lead} />
          </div>
        )}
      </div>
      {removal != null && (
        <div className="border-border relative z-10 border-t p-4">
          {removal}
        </div>
      )}
    </article>
  );
}
