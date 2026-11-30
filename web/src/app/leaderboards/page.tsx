// Standings sorted by descending points unless a column is selected.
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
      className="max-w-standings mx-auto px-4 py-5 lg:px-6 lg:py-6"
    >
      {searchParams.then((search) => {
        const { filters, sort, page, redirectOldUrl } =
          leaderboardRequest(search);
        if (redirectOldUrl) redirect(leaderboardHref(filters, sort, page));
        return <Leaderboards sort={sort} params={filters} page={page} />;
      })}
    </Page>
  );
}
