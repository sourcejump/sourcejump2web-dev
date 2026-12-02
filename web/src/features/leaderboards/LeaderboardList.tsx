// One leaderboard in full, by points or by completions, under the same choices as the overview it opens from.
import { api } from "@/api/client";
import { Empty } from "@/features/home/HomePanel";
import { currentStyles } from "@/features/ruleset/styles";
import { BoardHeader } from "./BoardHeader";
import {
  type BoardParams,
  BoardChoices,
  boardApiQuery,
  boardFrom,
  boardQuery,
  completedLabel,
  LIST_PAGE_SIZE,
} from "./BoardChoices";
import { PointsNote } from "./PointsNote";
import { StandingsTable } from "./StandingsTable";

export type Ranking = "points" | "completed";

const numbers = new Intl.NumberFormat("en");

export function listTitle(ranking: Ranking, track: string | undefined) {
  return ranking === "points"
    ? "Top players"
    : completedLabel(track === "bonuses" ? "bonuses" : "main");
}

export async function LeaderboardList({
  ranking,
  params,
}: {
  ranking: Ranking;
  params: BoardParams;
}) {
  const styles = await currentStyles();
  const board = boardFrom(params, styles);
  const list = await api
    .GET("/v1/leaderboards/{ranking}", {
      params: {
        path: { ranking },
        query: { ...boardApiQuery(board), limit: LIST_PAGE_SIZE },
      },
    })
    .then((result) => result.data)
    .catch(() => undefined);
  const query = boardQuery(board, styles);
  const label = completedLabel(board.track);

  const description = [
    board.legacy
      ? "Pre-2.0 records"
      : board.style
        ? styles.name(board.style)
        : "All styles",
    board.legacy ? null : board.track === "bonuses" ? "Bonuses" : "Main tracks",
    list ? `${numbers.format(list.total)} players` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="flex flex-col gap-6">
      <BoardHeader
        title={listTitle(ranking, board.track)}
        description={description}
        back={{ href: `/leaderboards${query}`, label: "Leaderboards" }}
      >
        <BoardChoices
          board={board}
          styles={styles}
          path={`/leaderboards/${ranking}`}
        />
      </BoardHeader>
      {!list ? (
        <div className="border-border bg-surface rounded-xl border">
          <Empty>
            This leaderboard couldn&apos;t be loaded. Try again in a moment.
          </Empty>
        </div>
      ) : list.standings.length === 0 ? (
        <div className="border-border bg-surface rounded-xl border">
          <Empty>
            {ranking === "points"
              ? !board.legacy && !list.points.tiers
                ? "Points start once maps have tiers."
                : "Nobody has points here yet."
              : "Nobody has finished one yet."}
          </Empty>
        </div>
      ) : (
        <StandingsTable key={query} first={list} completedLabel={label} />
      )}
      {list && ranking === "points" && (
        <PointsNote formula={list.points} legacy={board.legacy} />
      )}
    </div>
  );
}
