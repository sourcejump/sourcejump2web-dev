// The default leaderboard shows one sortable list, led by points, with completion and record columns beside it.
import { currentStyles } from "@/features/ruleset/styles";
import { type BoardParams, BoardChoices, boardFrom } from "./BoardChoices";
import { LeaderboardList } from "./LeaderboardList";

export async function Leaderboards({ params }: { params: BoardParams }) {
  const styles = await currentStyles();
  const board = boardFrom(params, styles);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only">Leaderboards</h1>
      <BoardChoices board={board} styles={styles} path="/leaderboards/points" />
      <LeaderboardList ranking="points" params={params} />
    </div>
  );
}
