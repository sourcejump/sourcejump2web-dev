// One standings table, ranked by points by default or by completed maps or bonuses.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Leaderboards } from "@/features/leaderboards/Leaderboards";
import {
  leaderboardHref,
  leaderboardRequest,
} from "@/features/leaderboards/boardRoute";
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
      {searchParams.then((search) => {
        const { filters, ranking, page, hadOldPaging } =
          leaderboardRequest(search);
        if (hadOldPaging) redirect(leaderboardHref(filters, ranking, page));
        return <Leaderboards ranking={ranking} params={filters} page={page} />;
      })}
    </Page>
  );
}
