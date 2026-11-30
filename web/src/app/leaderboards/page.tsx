// Leaderboards page: the top players by points and by completions, per style and track, and pre-2.0, each list
// paged on its own.
import type { Metadata } from "next";
import { Leaderboards } from "@/features/leaderboards/Leaderboards";
import { Page } from "@/ui/Page";

export const metadata: Metadata = {
  title: "Leaderboards",
  description: "Players ranked by points and completed maps, per style.",
};

export default function LeaderboardsPage({
  searchParams,
}: PageProps<"/leaderboards">) {
  return (
    <Page
      width="fill"
      className="mx-auto max-w-(--breakpoint-2xl) px-4 py-5 lg:px-6 lg:py-6"
    >
      {searchParams.then(
        ({ style, track, view, points_page, completed_page }) => (
          <Leaderboards
            params={{
              style: typeof style === "string" ? style : undefined,
              track: typeof track === "string" ? track : undefined,
              view: typeof view === "string" ? view : undefined,
            }}
            pages={{
              points: typeof points_page === "string" ? points_page : undefined,
              completed:
                typeof completed_page === "string" ? completed_page : undefined,
            }}
          />
        ),
      )}
    </Page>
  );
}
