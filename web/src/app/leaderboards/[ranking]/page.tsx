// Keep existing links to the old full standings pages working.
import { notFound, redirect } from "next/navigation";
import {
  leaderboardHref,
  leaderboardRequest,
} from "@/features/leaderboards/boardRoute";

export default async function LeaderboardListPage({
  params,
  searchParams,
}: PageProps<"/leaderboards/[ranking]">) {
  const [{ ranking }, search] = await Promise.all([params, searchParams]);
  if (ranking !== "points" && ranking !== "completed") notFound();
  const { filters, sort, page } = leaderboardRequest({
    ...search,
    rank: ranking,
  });
  redirect(leaderboardHref(filters, sort, page));
}
