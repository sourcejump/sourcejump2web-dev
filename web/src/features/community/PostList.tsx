// The Community page's posts, newest first, with a choice of kind and pagination. Nothing here
// depends on who is signed in; their buttons and staff tools load in the browser.
import { api } from "@/api/client";
import { LinkTabs } from "@/ui/LinkTabs";
import { NewPostButton } from "./NewPostButton";
import { PostCards, PostFeed } from "./PostCards";
import { communityHref } from "./posts";

const kinds = [
  { key: undefined, label: "All" },
  { key: "article", label: "Articles" },
  { key: "video", label: "Videos" },
] as const;
export async function PostList({
  params,
  preview,
}: {
  params: { kind?: string; before: string[] };
  preview: boolean;
}) {
  const kind = kinds.find((k) => k.key === params.kind)?.key;
  const cursor = params.before.at(-1);
  const list = preview
    ? (await import("./communityPreview")).previewPostList(kind, cursor)
    : (
        await api
          .GET("/v1/posts", {
            params: { query: { kind, cursor } },
          })
          .catch(() => undefined)
      )?.data;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-bold">Community</h1>
        {preview ? (
          <span className="text-text-muted text-xs">Sample posts</span>
        ) : (
          <NewPostButton />
        )}
      </header>
      <div>
        <LinkTabs
          label="Post type"
          tabs={kinds.map((k) => ({
            href: communityHref({ kind: k.key, preview }),
            label: k.label,
            current: k.key === kind,
          }))}
        />
      </div>

      {!list ? (
        <p className="border-border bg-surface text-text-muted rounded-xl border px-4 py-6 text-sm">
          Posts couldn&apos;t be loaded. Try again in a moment.
        </p>
      ) : preview ? (
        <PostFeed list={list} kind={kind} before={params.before} preview />
      ) : (
        <PostCards
          key={communityHref({ kind, before: params.before })}
          list={list}
          kind={kind}
          before={params.before}
        />
      )}
    </div>
  );
}
