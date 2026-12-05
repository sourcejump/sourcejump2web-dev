// One community post. The address is `/community/{id}-{slug}`; other forms of it redirect there.
import type { Metadata } from "next";
import { PostView } from "@/features/community/PostView";
import { Page } from "@/ui/Page";

export const metadata: Metadata = { title: "Community" };

export default function PostPage({
  params,
  searchParams,
}: PageProps<"/community/[post]">) {
  return (
    <Page width="fill" className="mx-auto max-w-3xl px-4 py-5 lg:px-6 lg:py-6">
      {Promise.all([params, searchParams]).then(([{ post }, { preview }]) => (
        <PostView
          path={decodeURIComponent(post)}
          preview={process.env.NODE_ENV === "development" && preview === "mock"}
        />
      ))}
    </Page>
  );
}
