"use client";
// Map personal bests with shareable sorting and pagination over the API's time-ordered pages.
import { ArrowDown, ArrowDownUp, ArrowUp } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { api, type Schemas } from "@/api/client";
import { LegacyBadge } from "@/features/legacy/LegacyBadge";
import type { View } from "@/features/legacy/views";
import { ReplayCell, ReplayHeaderCell } from "@/features/replays/ReplayLink";
import { RunLink } from "@/features/runs/RunLink";
import { formatDate, formatGap, formatTime } from "@/features/runs/time";
import { Avatar } from "@/ui/Avatar";
import { Badge } from "@/ui/Badge";
import { Button } from "@/ui/Button";
import { classNames } from "@/ui/classNames";
import { Flag } from "@/ui/Flag";
import { Link } from "@/ui/Link";
import { Medal } from "@/ui/Medal";
import { Pager } from "@/ui/Pager";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/ui/Table";
import {
  apiTimeOrder,
  mapBoardOrder,
  mapFinishDate,
  orderMapBoard,
  type MapBoardColumn,
} from "./mapBoardOrder";

const PAGE_SIZE = 25;
const CHUNK_SIZE = 100;
const number = new Intl.NumberFormat("en");
const sync = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });

export type BoardPage = Pick<
  Schemas["Leaderboard"],
  "entries" | "next_cursor" | "total" | "world_record_time" | "fastest_time"
>;
type Entry = Schemas["LeaderboardEntry"];

const columns = [
  { key: "rank", title: "Place", width: "w-16 max-sm:w-10" },
  { key: "player", title: "Player", width: "" },
  { key: "time", title: "Time", width: "w-24 max-sm:w-16" },
  { key: "gap", title: "Gap", width: "w-24 max-sm:w-16" },
  { key: "jumps", title: "Jumps", width: "hidden w-24 @3xl:table-cell" },
  { key: "strafes", title: "Strafes", width: "hidden w-24 @3xl:table-cell" },
  { key: "sync", title: "Sync", width: "hidden w-24 @3xl:table-cell" },
  { key: "date", title: "Date", width: "hidden w-36 @xl:table-cell" },
] satisfies { key: MapBoardColumn; title: string; width: string }[];

export function Leaderboard({
  map,
  style,
  track,
  view,
  first,
  me,
  now,
}: {
  map: string;
  style: string;
  track: number;
  view: View;
  first?: BoardPage;
  me: string | undefined;
  now: number;
}) {
  const params = useSearchParams();
  const pathname = usePathname();
  const order = useMemo(
    () => mapBoardOrder(params.get("sort"), params.get("direction")),
    [params],
  );
  const requested = Number(params.get("page") ?? 1);
  const wanted =
    Number.isSafeInteger(requested) && requested >= 1 ? requested : 1;
  const [board, setBoard] = useState<BoardPage | undefined>(first);
  const [failed, setFailed] = useState(false);
  const [mine, setMine] = useState<Entry | undefined>();
  const [firstShown, setFirstShown] = useState(first);
  if (firstShown !== first) {
    setFirstShown(first);
    setBoard(first);
    setFailed(false);
    setMine(undefined);
  }

  const total = board?.next_cursor ? board.total : (board?.entries.length ?? 0);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(wanted, pageCount);
  const cursor = board?.next_cursor ?? undefined;
  const loading =
    !board ||
    (cursor !== undefined &&
      (!apiTimeOrder(order) ||
        board.entries.length < Math.min(total, page * PAGE_SIZE)));

  useEffect(() => {
    if (!loading || failed) return;
    const request = new AbortController();
    void api
      .GET("/v1/maps/{map}/leaderboard", {
        params: {
          path: { map },
          query: { style, track, view, limit: CHUNK_SIZE, cursor },
        },
        signal: request.signal,
      })
      .then(({ data }) => {
        if (request.signal.aborted) return;
        if (!data || (cursor && data.next_cursor === cursor)) {
          setFailed(true);
          return;
        }
        setBoard((previous) =>
          cursor && previous
            ? { ...data, entries: [...previous.entries, ...data.entries] }
            : data,
        );
      })
      .catch(() => {
        if (!request.signal.aborted) setFailed(true);
      });
    return () => request.abort();
  }, [map, style, track, view, cursor, loading, failed]);

  useEffect(() => {
    if (
      !me ||
      view !== "current" ||
      first?.entries.some((entry) => entry.player.steamid64 === me)
    )
      return;
    const request = new AbortController();
    void api
      .GET("/v1/maps/{map}/leaderboard", {
        params: {
          path: { map },
          query: { style, track, limit: 1, player: me },
        },
        signal: request.signal,
      })
      .then(({ data }) => {
        if (!request.signal.aborted) setMine(data?.player_entry ?? undefined);
      })
      .catch(() => undefined);
    return () => request.abort();
  }, [map, style, track, view, first, me]);

  const ordered = useMemo(
    () => (board && !loading ? orderMapBoard(board.entries, order) : []),
    [board, loading, order],
  );
  const start = (page - 1) * PAGE_SIZE;
  const shown = ordered.slice(start, start + PAGE_SIZE);
  const ownEntry =
    view === "current" && me
      ? (board?.entries.find((entry) => entry.player.steamid64 === me) ?? mine)
      : undefined;
  const pinned =
    ownEntry && !shown.some((entry) => entry.run_id === ownEntry.run_id)
      ? ownEntry
      : undefined;

  function href(to: number, sort = order) {
    const next = new URLSearchParams(params);
    if (to > 1) next.set("page", String(to));
    else next.delete("page");
    if (sort) {
      next.set("sort", sort.column);
      next.set("direction", sort.direction);
    } else {
      next.delete("sort");
      next.delete("direction");
    }
    const query = next.toString();
    return query ? `${pathname}?${query}` : pathname;
  }

  function go(to: number, sort = order) {
    setFailed(false);
    window.history.pushState(null, "", href(Math.min(to, pageCount), sort));
  }

  function sortBy(column: MapBoardColumn) {
    const current =
      order?.column === column
        ? order.direction
        : order === null && column === "time"
          ? "asc"
          : undefined;
    const direction =
      current === "asc" ||
      (!current && (column === "date" || column === "sync"))
        ? "desc"
        : "asc";
    go(1, mapBoardOrder(column, direction));
  }

  return (
    <section className="grid min-w-0 gap-3" aria-label="Map leaderboard">
      <Table
        aria-label="Personal bests"
        aria-busy={loading && !failed}
        className="max-sm:[&_td]:px-1 sm:@max-4xl:[&_td]:px-2.5 max-sm:[&_th]:px-1 sm:@max-4xl:[&_th]:px-2.5"
      >
        <TableHead>
          <tr>
            {columns
              .map(({ key, title, width }) => {
                const direction =
                  order?.column === key ? order.direction : undefined;
                const Arrow =
                  direction === "asc"
                    ? ArrowUp
                    : direction === "desc"
                      ? ArrowDown
                      : ArrowDownUp;
                return (
                  <TableHeaderCell
                    key={key}
                    centered={key !== "player"}
                    className={width}
                    aria-sort={
                      direction === "asc"
                        ? "ascending"
                        : direction === "desc"
                          ? "descending"
                          : undefined
                    }
                  >
                    <button
                      type="button"
                      onClick={() => sortBy(key)}
                      className={classNames(
                        "group hover:text-text relative inline-flex h-9 items-center rounded-sm",
                        direction && "text-text font-semibold",
                      )}
                    >
                      {title}
                      {(key !== "time" || direction) && (
                        <Arrow
                          aria-hidden
                          className={classNames(
                            "absolute left-full ml-0.5 size-3",
                            !direction &&
                              "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
                          )}
                        />
                      )}
                    </button>
                  </TableHeaderCell>
                );
              })
              .flatMap((header, index) =>
                index === 2
                  ? [header, <ReplayHeaderCell key="replay" />]
                  : [header],
              )}
          </tr>
        </TableHead>
        <TableBody>
          {shown.map((entry) => (
            <EntryRow
              key={`${entry.legacy ? "pre" : "run"}-${entry.run_id}`}
              entry={entry}
              board={board}
              view={view}
              mine={entry.player.steamid64 === me}
              now={now}
            />
          ))}
          {shown.length === 0 && (
            <tr>
              <td colSpan={9} className="text-text-muted px-4 py-6">
                {failed ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <span role="status">
                      This board couldn&apos;t be loaded.
                    </span>
                    <Button size="sm" onClick={() => setFailed(false)}>
                      Retry
                    </Button>
                  </div>
                ) : loading ? (
                  <span role="status">
                    {apiTimeOrder(order)
                      ? "Loading results…"
                      : "Loading all results for sorting…"}
                  </span>
                ) : (
                  "No times on this board yet."
                )}
              </td>
            </tr>
          )}
        </TableBody>
        {pinned && !loading && (
          <TableBody aria-label="Your place">
            <EntryRow
              entry={pinned}
              board={board}
              view={view}
              mine
              separated
              now={now}
            />
          </TableBody>
        )}
      </Table>
      {pageCount > 1 ? (
        <Pager
          page={page}
          pageCount={pageCount}
          total={total}
          noun="players"
          href={href}
          onPageChange={go}
        />
      ) : (
        total > 0 && (
          <p className="text-text-muted text-sm tabular-nums">
            {number.format(total)} {total === 1 ? "player" : "players"}
          </p>
        )
      )}
    </section>
  );
}

function EntryRow({
  entry,
  board,
  view,
  mine,
  now,
  separated,
}: {
  entry: Entry;
  board: BoardPage | undefined;
  view: View;
  mine: boolean;
  now: number;
  separated?: boolean;
}) {
  const fastest = board?.fastest_time;
  const record = board?.world_record_time;
  const precision =
    fastest == null ? null : Math.round((entry.time - fastest) * 1000);
  const date = entry.finished_at;

  return (
    <TableRow highlight={mine} separated={separated}>
      <TableCell className="text-center">
        <Medal placement={entry.rank} plain={view !== "current"} />
      </TableCell>
      <TableCell>
        <span className="flex items-center gap-2">
          <Link
            href={`/players/${entry.player.steamid64}`}
            className="hover:text-accent flex min-w-0 items-center gap-2 transition-colors duration-(--duration-fast)"
          >
            <Avatar
              name={entry.player.name}
              src={entry.player.avatar_url ?? undefined}
              size="sm"
            />
            <span className="compact:max-w-24 max-w-16 truncate sm:max-w-none">
              {entry.player.name}
            </span>
          </Link>
          <span className="hidden sm:contents">
            <Flag code={entry.player.country_code} />
          </span>
          {entry.legacy && <LegacyBadge />}
        </span>
      </TableCell>
      <TableCell className="text-center tabular-nums">
        <RunLink
          runId={entry.run_id}
          legacy={entry.legacy}
          className="font-bold decoration-white underline-offset-4 hover:underline focus-visible:underline"
        >
          {formatTime(entry.time)}
        </RunLink>
      </TableCell>
      <ReplayCell runId={entry.run_id} hasReplay={entry.has_replay} />
      <TableCell className="text-center tabular-nums">
        {!entry.legacy && entry.time === record ? (
          <Badge tone="accent">WR</Badge>
        ) : precision === null || entry.time === fastest ? (
          <span className="text-text-subtle">–</span>
        ) : (
          <span className={precision > 0 ? "text-danger" : "text-text-muted"}>
            {formatGap(precision / 1000)}
          </span>
        )}
      </TableCell>
      <TableCell className="text-text-muted hidden text-center tabular-nums @3xl:table-cell">
        {entry.jumps}
      </TableCell>
      <TableCell className="text-text-muted hidden text-center tabular-nums @3xl:table-cell">
        {entry.strafes}
      </TableCell>
      <TableCell className="text-text-muted hidden text-center tabular-nums @3xl:table-cell">
        {sync.format(entry.sync)}%
      </TableCell>
      <TableCell className="text-text-muted hidden text-center tabular-nums @xl:table-cell">
        {date ? (
          <time dateTime={date} title={formatDate(date)}>
            {mapFinishDate(date, new Date(now))}
          </time>
        ) : (
          "–"
        )}
      </TableCell>
    </TableRow>
  );
}
