// Community page: posts and videos by players allowed to post, newest first.
import type { Metadata } from "next";
import { PostList } from "@/features/community/PostList";
import { Page } from "@/ui/Page";

export const metadata: Metadata = {
  title: "Community",
  description: "Posts and videos from the SourceJump community.",
};

export default function CommunityPage({
  searchParams,
}: PageProps<"/community">) {
  return (
    <Page width="fill" className="mx-auto max-w-5xl px-4 py-5 lg:px-6 lg:py-6">
      {searchParams.then((params) => (
        <PostList
          params={{
            kind: first(params.kind),
            before: Array.isArray(params.before)
              ? params.before.filter(Boolean)
              : params.before
                ? [params.before]
                : [],
          }}
          preview={
            process.env.NODE_ENV === "development" && params.preview === "mock"
          }
        />
      ))}
    </Page>
  );
}

/** A repeated query parameter counts by its first value. */
function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
