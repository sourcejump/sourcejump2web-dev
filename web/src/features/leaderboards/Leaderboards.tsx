// One points leaderboard with sortable headers for the selected style, track and era.
import { Empty } from "@/features/home/HomePanel";
import { currentStyles } from "@/features/ruleset/styles";
import {
  BoardChoices,
  boardApiQuery,
  boardFrom,
  boardParams,
  sortForBoard,
} from "./BoardChoices";
import {
  DEFAULT_SORT,
  leaderboardHref,
  type BoardParams,
  type BoardSort,
  standingsChunk,
} from "./boardRoute";
import { PointsNote } from "./PointsNote";
import { loadStandings } from "./standingsData";
import { StandingsTable } from "./StandingsTable";
import { LiveSearch } from "@/features/site/LiveSearch";

export async function Leaderboards({
  sort: requestedSort,
  params,
  page,
}: {
  sort: BoardSort;
  params: BoardParams;
  page: number;
}) {
  const chunk = standingsChunk(page);
  const styles = await currentStyles();
  const board = boardFrom(params, styles);
  const boardSort = sortForBoard(board, requestedSort);
  const apiQuery = boardApiQuery(board);
  const filters = { ...boardParams(board, styles), q: params.q };
  const list = await loadStandings(apiQuery, boardSort, chunk, filters.q).catch(
    () => undefined,
  );

  const sort =
    list && !list.ranked && boardSort.column === "rank"
      ? DEFAULT_SORT
      : boardSort;
  const searchKeep = new URLSearchParams(leaderboardHref(filters, sort));
  searchKeep.delete("q");

  return (
    <>
      <h1 className="sr-only">Leaderboards</h1>
      <section
        aria-label="Standings"
        className="border-border bg-surface min-w-0 overflow-hidden rounded-xl border"
      >
        <div className="border-border flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center sm:justify-between">
          <LiveSearch
            action="/leaderboards"
            placeholder="Search players"
            maxLength={80}
            q={filters.q ?? ""}
            keep={Object.fromEntries(searchKeep.entries())}
          />
          <div className="sm:ml-auto">
            <BoardChoices
              board={board}
              styles={styles}
              sort={sort}
              q={filters.q}
            />
          </div>
        </div>
        {!list ? (
          <Empty>
            This leaderboard couldn&apos;t be loaded. Try again in a moment.
          </Empty>
        ) : !list.standings.length ? (
          <Empty>
            {filters.q
              ? `No players match “${filters.q}” on this leaderboard.`
              : chunk > 0
                ? "There's no page this far."
                : !board.legacy && !list.points.tiers
                  ? "Points start once maps have tiers."
                  : "Nobody has points here yet."}
          </Empty>
        ) : (
          <StandingsTable
            key={`${leaderboardHref(filters, sort)}:${chunk}`}
            sort={sort}
            params={filters}
            apiQuery={list.apiPaging ? apiQuery : undefined}
            hasPointsRank={list.ranked}
            first={list.standings}
            firstChunk={chunk}
            total={list.total}
            outOf={list.out_of}
            legacy={list.view === "legacy"}
            bonuses={list.track === "bonuses"}
          />
        )}
        {list && <PointsNote formula={list.points} legacy={board.legacy} />}
      </section>
    </>
  );
}
