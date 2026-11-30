"use client";
// The current standings page, with compact rows and the ranked metric first.
import { ChevronDown } from "lucide-react";
import type { Schemas } from "@/api/client";
import { avatarSrc } from "@/features/players/avatarSrc";
import { Avatar } from "@/ui/Avatar";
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
import type { Ranking } from "./boardRoute";
import { useStandingsPages } from "./useStandingsPages";

const numbers = new Intl.NumberFormat("en");
const percent = new Intl.NumberFormat("en", {
  style: "percent",
  maximumFractionDigits: 2,
});

type Standing = Schemas["ListedStanding"];

export function StandingsTable({
  ranking,
  apiQuery,
  first,
  firstChunk,
  total,
  outOf,
  legacy,
  bonuses,
}: {
  ranking: Ranking;
  apiQuery: Record<string, string | undefined>;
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
  } = useStandingsPages({ ranking, apiQuery, first, firstChunk, total });
  const byPoints = ranking === "points";
  const pointsHeader = <MetricHeader ranked={byPoints}>Points</MetricHeader>;
  const finishedHeader = (
    <MetricHeader ranked={!byPoints}>
      {bonuses ? "Bonuses" : "Maps"} finished
    </MetricHeader>
  );

  if (!shown) {
    return (
      <p className="text-text-muted px-4 py-5 text-sm" role="status">
        {failed
          ? "This page couldn't be loaded. Try again in a moment."
          : "Loading…"}
      </p>
    );
  }

  return (
    <>
      <Table
        flush
        aria-label={
          byPoints
            ? "Players ranked by points"
            : "Players ranked by completed tracks"
        }
        className="[&_td]:h-10"
        phoneLead={byPoints ? "9.75rem" : "10.5rem"}
      >
        <TableHead className="bg-surface-raised">
          <tr>
            <TableHeaderCell centered className="w-px">
              Rank
            </TableHeaderCell>
            <TableHeaderCell phoneFill className="w-full">
              Player
            </TableHeaderCell>
            {byPoints ? (
              <>
                {pointsHeader}
                {finishedHeader}
              </>
            ) : (
              <>
                {finishedHeader}
                {pointsHeader}
              </>
            )}
            <TableHeaderCell numeric>Completion</TableHeaderCell>
            {!legacy && (
              <TableHeaderCell numeric>
                {bonuses ? "Bonus records" : "World records"}
              </TableHeaderCell>
            )}
          </tr>
        </TableHead>
        <TableBody>
          {shown.map((standing) => {
            const points = (
              <MetricCell value={standing.points} ranked={byPoints} />
            );
            const finished = (
              <MetricCell value={standing.completed} ranked={!byPoints} />
            );

            return (
              <TableRow key={standing.player.steamid64}>
                <TableCell className="text-center tabular-nums">
                  <Medal placement={standing.rank} />
                </TableCell>
                <TableCell phoneFill>
                  <Link
                    href={`/players/${standing.player.steamid64}`}
                    className="hover:text-accent flex min-w-0 items-center gap-2 font-semibold transition-colors duration-(--duration-fast)"
                  >
                    <Avatar
                      name={standing.player.name}
                      src={avatarSrc(standing.player)}
                      size="sm"
                      className="max-xs:hidden"
                    />
                    {standing.player.country_code && (
                      <Flag code={standing.player.country_code} />
                    )}
                    <span className="truncate">{standing.player.name}</span>
                  </Link>
                </TableCell>
                {byPoints ? (
                  <>
                    {points}
                    {finished}
                  </>
                ) : (
                  <>
                    {finished}
                    {points}
                  </>
                )}
                <TableCell numeric className="text-text-muted">
                  {outOf > 0 ? percent.format(standing.completed / outOf) : "—"}
                </TableCell>
                {!legacy && (
                  <TableCell
                    numeric
                    className={
                      standing.world_records && standing.world_records > 0
                        ? "text-gold font-medium"
                        : "text-text-subtle"
                    }
                  >
                    {standing.world_records == null
                      ? "—"
                      : numbers.format(standing.world_records)}
                  </TableCell>
                )}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {pageCount > 1 && (
        <div
          className="border-border border-t px-4 py-3"
          onClickCapture={onPagerClick}
          onSubmitCapture={onPagerSubmit}
        >
          <Pager
            page={page}
            pageCount={pageCount}
            total={total}
            noun={total === 1 ? "player" : "players"}
            href={pageHref}
          />
        </div>
      )}
    </>
  );
}

function MetricHeader({
  ranked,
  children,
}: {
  ranked: boolean;
  children: React.ReactNode;
}) {
  return (
    <TableHeaderCell numeric aria-sort={ranked ? "descending" : undefined}>
      <span
        className={classNames(
          "inline-flex items-center gap-1.5",
          ranked && "text-text font-semibold",
        )}
      >
        {children}
        {ranked && <ChevronDown aria-hidden className="size-3.5 shrink-0" />}
      </span>
    </TableHeaderCell>
  );
}

function MetricCell({ ranked, value }: { ranked: boolean; value: number }) {
  return (
    <TableCell numeric className={ranked ? "font-bold" : "text-text-muted"}>
      {numbers.format(value)}
    </TableCell>
  );
}
