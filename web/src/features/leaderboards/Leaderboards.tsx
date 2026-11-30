// The selected ranking, with one table for the current style, track and era.
import { api } from "@/api/client";
import { Empty } from "@/features/home/HomePanel";
import { currentStyles } from "@/features/ruleset/styles";
import { BoardHeader } from "./BoardHeader";
import {
  BoardChoices,
  boardApiQuery,
  boardFrom,
  boardHref,
} from "./BoardChoices";
import {
  type BoardParams,
  type Ranking,
  STANDINGS_CHUNK,
  standingsChunk,
} from "./boardRoute";
import { PointsNote } from "./PointsNote";
import { StandingsTable } from "./StandingsTable";

const numbers = new Intl.NumberFormat("en");

export async function Leaderboards({
  ranking,
  params,
  page,
}: {
  ranking: Ranking;
  params: BoardParams;
  page: number;
}) {
  const chunk = standingsChunk(page);
  const styles = await currentStyles();
  const board = boardFrom(params, styles);
  const apiQuery = boardApiQuery(board);
  const list = await api
    .GET("/v1/leaderboards/{ranking}", {
      params: {
        path: { ranking },
        query: {
          ...apiQuery,
          limit: STANDINGS_CHUNK,
          offset: chunk * STANDINGS_CHUNK,
        },
      },
    })
    .then((result) => result.data)
    .catch(() => undefined);

  const bonuses = board.track === "bonuses";
  const description = list
    ? `${numbers.format(list.total)} players · ${numbers.format(list.out_of)} ${bonuses ? "bonus tracks" : "maps"}`
    : undefined;

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <BoardHeader title="Leaderboards" description={description} />
      <section
        aria-label="Standings"
        className="border-border bg-surface min-w-0 overflow-hidden rounded-xl border"
      >
        <div className="border-border border-b p-3">
          <BoardChoices board={board} styles={styles} ranking={ranking} />
        </div>
        {!list ? (
          <Empty>
            This leaderboard couldn&apos;t be loaded. Try again in a moment.
          </Empty>
        ) : list.standings.length === 0 ? (
          <Empty>
            {chunk > 0
              ? "There's no page this far."
              : ranking === "completed"
                ? "Nobody has finished one yet."
                : !board.legacy && !list.points.tiers
                  ? "Points start once maps have tiers."
                  : "Nobody has points here yet."}
          </Empty>
        ) : (
          <StandingsTable
            key={boardHref(board, styles, ranking)}
            ranking={ranking}
            apiQuery={apiQuery}
            first={list.standings}
            firstChunk={chunk}
            total={list.total}
            outOf={list.out_of}
            legacy={list.view === "legacy"}
            bonuses={list.track === "bonuses"}
          />
        )}
        {list && ranking === "points" && (
          <PointsNote formula={list.points} legacy={board.legacy} />
        )}
      </section>
    </div>
  );
}
