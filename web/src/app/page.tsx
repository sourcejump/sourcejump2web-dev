// Home page: the latest SourceJump video, the busiest servers, and the newest records, players and maps.
import { Home } from "@/features/home/Home";
import { Page } from "@/ui/Page";

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const { twitch } = await searchParams;
  return (
    <Page width="fill">
      <h1 className="sr-only">SourceJump</h1>
      <Home twitchDemo={twitch === "demo"} />
    </Page>
  );
}
