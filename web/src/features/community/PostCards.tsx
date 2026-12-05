"use client";
// The Community page's posts and pagination. Everyone gets the published posts rendered on the
// server; staff who hold manage_posts then get the same page from the browser with removed posts in place.
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Schemas } from "@/api/client";
import { DISCORD_URL } from "@/features/site/community";
import { RemovalNote } from "@/features/staff/posts/RemovalNote";
import { useStaffPosts } from "@/features/staff/posts/useStaffPosts";
import { Button, ButtonAnchor, ButtonLink } from "@/ui/Button";
import { classNames } from "@/ui/classNames";
import { PostCard } from "./PostCard";
import { communityHref } from "./posts";

export function PostCards({ list, kind, before }: FeedProps) {
  const staff = useStaffPosts({ kind, before: before.at(-1) });
  return (
    <PostFeed
      list={staff?.list ?? list}
      kind={kind}
      before={before}
      staff={staff}
    />
  );
}

type FeedProps = {
  list: Schemas["StaffPostList"];
  kind?: Schemas["PostKind"];
  before: string[];
};

export function PostFeed({
  list,
  kind,
  before,
  preview = false,
  staff,
}: FeedProps & {
  preview?: boolean;
  staff?: ReturnType<typeof useStaffPosts>;
}) {
  const page = before.length + 1;
  if (list.posts.length === 0) {
    return (
      <section className="border-border bg-surface flex flex-col items-start gap-3 rounded-xl border p-5">
        <h2 className="font-display text-lg font-bold">
          {page > 1
            ? "No older posts"
            : kind === "video"
              ? "No videos yet"
              : kind === "article"
                ? "No articles yet"
                : "No posts yet"}
        </h2>
        {page > 1 ? (
          <ButtonLink href={communityHref({ kind, preview })} size="sm">
            Back to latest
          </ButtonLink>
        ) : (
          <ButtonAnchor
            href={DISCORD_URL}
            size="sm"
            target="_blank"
            rel="noreferrer"
          >
            Join the Discord
          </ButtonAnchor>
        )}
      </section>
    );
  }
  return (
    <>
      <ul className="grid gap-3 md:grid-cols-2">
        {list.posts.map((post, index) => {
          const lead = page === 1 && index === 0;
          return (
            <li
              key={post.id}
              className={classNames(
                "min-w-0",
                lead && "md:col-span-2",
                page > 1 ? "md:last:odd:col-span-2" : "md:last:even:col-span-2",
              )}
            >
              <PostCard
                post={post}
                lead={lead}
                preview={preview}
                removal={
                  staff && post.removal ? (
                    <RemovalNote
                      post={post}
                      removal={post.removal}
                      me={staff.me}
                      onRestored={staff.reload}
                    />
                  ) : undefined
                }
              />
            </li>
          );
        })}
      </ul>
      {(page > 1 || list.next_cursor) && (
        <nav
          aria-label="Community pages"
          className="flex items-center justify-center gap-2"
        >
          {page > 1 ? (
            <ButtonLink
              href={communityHref({
                kind,
                before: before.slice(0, -1),
                preview,
              })}
              size="sm"
              aria-label="Previous page"
            >
              <ChevronLeft aria-hidden />
            </ButtonLink>
          ) : (
            <Button disabled size="sm" aria-label="Previous page">
              <ChevronLeft aria-hidden />
            </Button>
          )}
          <span
            aria-current="page"
            className="border-border bg-surface text-text-muted inline-flex h-8 items-center rounded-md border px-3 text-sm tabular-nums"
          >
            Page {page}
          </span>
          {list.next_cursor ? (
            <ButtonLink
              href={communityHref({
                kind,
                before: [...before, list.next_cursor],
                preview,
              })}
              size="sm"
              aria-label="Next page"
            >
              <ChevronRight aria-hidden />
            </ButtonLink>
          ) : (
            <Button disabled size="sm" aria-label="Next page">
              <ChevronRight aria-hidden />
            </Button>
          )}
        </nav>
      )}
    </>
  );
}
