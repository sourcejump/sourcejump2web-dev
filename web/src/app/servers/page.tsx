import type { Metadata } from "next";
import { ServerList } from "@/features/servers/ServerList";
import { Page } from "@/ui/Page";

export const metadata: Metadata = {
  title: "Servers",
  description: "Bhop servers running the SourceJump plugin.",
};

export default function ServersPage({ searchParams }: PageProps<"/servers">) {
  return (
    <Page
      width="fill"
      className="mx-auto max-w-5xl gap-3 px-4 py-5 lg:px-6 lg:py-6"
    >
      <h1 className="sr-only">Servers</h1>
      {searchParams.then(({ preview }) => (
        <ServerList
          mock={process.env.NODE_ENV === "development" && preview === "mock"}
        />
      ))}
    </Page>
  );
}
