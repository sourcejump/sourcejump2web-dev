"use client";
// Standings with fixed column positions and globally sortable headers.
import { ArrowDown, ArrowDownUp, ArrowUp, Search } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Avatar } from "@/ui/Avatar";
import { classNames } from "@/ui/classNames";
import { Flag } from "@/ui/Flag";
import { Link } from "@/ui/Link";
import { Medal } from "@/ui/Medal";
import { Input } from "@/ui/Input";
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
  type BoardParams,
  type BoardSort,
  initialDirection,
  leaderboardHref,
  type SortColumn,
} from "./boardRoute";
import type { StandingsQuery } from "./standingsData";
import type { Standing } from "./standingsOrder";
import { useStandingsPages } from "./useStandingsPages";

const numbers = new Intl.NumberFormat("en");
const percent = new Intl.NumberFormat("en", {
  style: "percent",
  maximumFractionDigits: 2,
});

export function StandingsTable({
  sort,
  params,
  apiQuery,
  hasPointsRank,
  first,
  firstChunk,
  total,
  outOf,
  legacy,
  bonuses,
}: {
  sort: BoardSort;
  params: BoardParams;
  apiQuery?: StandingsQuery;
  hasPointsRank: boolean;
  first: Standing[];
  firstChunk: number;
  total: number;
  outOf: number;
  legacy: boolean;
  bonuses: boolean;
}) {
  const {
    page,
    pageCount,
    shown,
    failed,
    pageHref,
    onPagerClick,
    onPagerSubmit,
  } = useStandingsPages({
    sort,
    filters: params,
    apiQuery,
    first,
    firstChunk,
    total,
  });
  const sortHeaders = { sort, params };
  const mainRecords = !legacy && !bonuses;
  const bonusRecords = !legacy && bonuses;
  const [query, setQuery] = useState("");

  if (!shown) {
    return (
      <p className="text-text-muted px-4 py-5 text-sm" role="status">
        {failed
          ? "This page couldn't be loaded. Try again in a moment."
          : "Loading…"}
      </p>
    );
  }

  const matching = query.trim()
    ? shown.filter((standing) =>
        `${standing.player.name} ${standing.player.steamid64}`
          .toLocaleLowerCase()
          .includes(query.trim().toLocaleLowerCase()),
      )
    : shown;

  return (
    <>
      <div className="border-border flex justify-end border-b p-3">
        <Input
          icon={Search}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search players on this page"
          aria-label="Search players on this page"
          size="sm"
          className="w-full sm:max-w-64"
        />
      </div>
      <Table
        flush
        aria-label="Leaderboard standings"
        className="md:[&_table]:table-fixed [&_td]:h-10 md:[&_td]:px-2 md:[&_th]:px-2"
        phoneLead="9.5rem"
      >
        <TableHead className="bg-surface-raised">
          <tr>
            <SortHeader column="rank" enabled={hasPointsRank} {...sortHeaders}>
              Rank
            </SortHeader>
            <SortHeader column="player" {...sortHeaders}>
              Player
            </SortHeader>
            <SortHeader column="points" {...sortHeaders}>
              Points
            </SortHeader>
            <SortHeader column="finished" {...sortHeaders}>
              {bonuses ? "Bonuses finished" : "Maps finished"}
            </SortHeader>
            <SortHeader
              column="completion"
              enabled={outOf > 0}
              {...sortHeaders}
            >
              Completion
            </SortHeader>
            <SortHeader column="records" enabled={mainRecords} {...sortHeaders}>
              World records
            </SortHeader>
            <SortHeader
              column="bonus-records"
              enabled={bonusRecords}
              {...sortHeaders}
            >
              Bonus records
            </SortHeader>
          </tr>
        </TableHead>
        <TableBody>
          {matching.map((standing) => (
            <TableRow key={standing.player.steamid64}>
              <TableCell className="text-center tabular-nums">
                {standing.rank == null ? (
                  "—"
                ) : (
                  <Medal placement={standing.rank} />
                )}
              </TableCell>
              <TableCell phoneFill>
                <Link
                  href={`/players/${standing.player.steamid64}`}
                  className="hover:text-accent flex min-w-0 items-center gap-2 font-semibold transition-colors duration-(--duration-fast)"
                >
                  <Avatar
                    name={standing.player.name}
                    src={standing.player.avatar_url ?? undefined}
                    size="sm"
                    className="max-xs:hidden"
                  />
                  {standing.player.country_code && (
                    <Flag code={standing.player.country_code} />
                  )}
                  <span className="truncate">{standing.player.name}</span>
                </Link>
              </TableCell>
              <MetricCell selected={sort.column === "points"}>
                {numbers.format(standing.points)}
              </MetricCell>
              <MetricCell selected={sort.column === "finished"}>
                {numbers.format(standing.completed)}
              </MetricCell>
              <MetricCell selected={sort.column === "completion"}>
                {outOf > 0 ? percent.format(standing.completed / outOf) : "—"}
              </MetricCell>
              <RecordCell value={mainRecords ? standing.world_records : null} />
              <RecordCell
                value={bonusRecords ? standing.world_records : null}
              />
            </TableRow>
          ))}
          {matching.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={7}
                className="text-text-muted py-6 text-center"
              >
                No players on this page match “{query.trim()}”.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      <div
        className="border-border border-t px-4 py-3"
        onClickCapture={onPagerClick}
        onSubmitCapture={onPagerSubmit}
      >
        {pageCount > 1 ? (
          <Pager
            page={page}
            pageCount={pageCount}
            total={total}
            noun="players"
            href={pageHref}
          />
        ) : (
          <span className="text-text-subtle text-sm tabular-nums">
            {numbers.format(total)} {total === 1 ? "player" : "players"}
          </span>
        )}
      </div>
    </>
  );
}

const columnWidths: Record<SortColumn, string> = {
  rank: "md:w-14",
  player: "w-full md:w-auto",
  points: "md:w-18",
  finished: "md:w-32",
  completion: "md:w-25",
  records: "md:w-32",
  "bonus-records": "md:w-33",
};

function SortHeader({
  column,
  sort,
  params,
  enabled = true,
  children,
}: {
  column: SortColumn;
  sort: BoardSort;
  params: BoardParams;
  enabled?: boolean;
  children: ReactNode;
}) {
  const active = enabled && sort.column === column;
  const ascending = sort.direction === "asc";
  const direction = active
    ? ascending
      ? "desc"
      : "asc"
    : initialDirection(column);
  const Arrow = active ? (ascending ? ArrowUp : ArrowDown) : ArrowDownUp;
  const isPlayer = column === "player";
  return (
    <TableHeaderCell
      centered={!isPlayer}
      phoneFill={isPlayer}
      className={classNames("md:tracking-wide", columnWidths[column])}
      aria-sort={active ? (ascending ? "ascending" : "descending") : undefined}
    >
      {enabled ? (
        <Link
          href={leaderboardHref(params, { column, direction })}
          scroll={false}
          className={classNames(
            "group hover:text-text focus-visible:outline-accent relative inline-flex h-9 items-center rounded-sm focus-visible:outline",
            active && "text-text font-semibold",
          )}
        >
          <span className="relative inline-flex items-center">
            {children}
            <Arrow
              aria-hidden
              className={classNames(
                "absolute left-full ml-0.5 size-3",
                !active &&
                  "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
              )}
            />
          </span>
        </Link>
      ) : (
        children
      )}
    </TableHeaderCell>
  );
}

function MetricCell({
  selected,
  children,
}: {
  selected: boolean;
  children: ReactNode;
}) {
  return (
    <TableCell
      className={classNames(
        "text-center tabular-nums",
        selected ? "font-bold" : "text-text-muted",
      )}
    >
      {children}
    </TableCell>
  );
}

function RecordCell({ value }: { value?: number | null }) {
  return (
    <TableCell
      className={classNames(
        "text-center tabular-nums",
        value && value > 0 ? "text-gold font-medium" : "text-text-subtle",
      )}
    >
      {value == null ? "—" : numbers.format(value)}
    </TableCell>
  );
}
