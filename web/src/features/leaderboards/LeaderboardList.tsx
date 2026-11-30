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
  STANDINGS_CHUNK,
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
  page: requested,
}: {
  ranking: Ranking;
  params: BoardParams;
  /** `?page=` as given. */
  page?: string;
}) {
  const page = Math.max(1, Math.floor(Number(requested)) || 1);
  // The chunk of players the page falls in; the table turns pages within it, and loads the chunks beside it ahead.
  const chunk = Math.floor(((page - 1) * LIST_PAGE_SIZE) / STANDINGS_CHUNK);
  const styles = await currentStyles();
  const board = boardFrom(params, styles);
  const list = await api
    .GET("/v1/leaderboards/{ranking}", {
      params: {
        path: { ranking },
        query: {
          ...boardApiQuery(board),
          limit: STANDINGS_CHUNK,
          offset: chunk * STANDINGS_CHUNK,
        },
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
            {chunk > 0
              ? "There's no page this far."
              : ranking === "points"
                ? !board.legacy && !list.points.tiers
                  ? "Points start once maps have tiers."
                  : "Nobody has points here yet."
                : "Nobody has finished one yet."}
          </Empty>
        </div>
      ) : (
        // Keyed by the board, so another choice starts again from what the server sent.
        <StandingsTable
          key={query}
          ranking={ranking}
          apiQuery={boardApiQuery(board)}
          first={list.standings}
          firstChunk={chunk}
          total={list.total}
          outOf={list.out_of}
          legacy={list.view === "legacy"}
          path={`/leaderboards/${ranking}`}
          completedLabel={label}
        />
      )}
      {list && ranking === "points" && (
        <PointsNote formula={list.points} legacy={board.legacy} />
      )}
    </div>
  );
}
