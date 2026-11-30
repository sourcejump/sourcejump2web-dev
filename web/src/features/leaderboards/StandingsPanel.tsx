"use client";
// One list of the Leaderboards page, a page of 20 at a time, turning without a wait (`useStandingsPages`).
import { CircleCheckBig, Crown } from "lucide-react";
import type { Schemas } from "@/api/client";
import { Pager } from "@/ui/Pager";
import { OVERVIEW_PAGE_SIZE as PAGE_SIZE } from "./BoardChoices";
import { RankPanel } from "./RankPanel";
import { useStandingsPages } from "./useStandingsPages";

type Standing = Schemas["ListedStanding"];
type Ranking = Schemas["Ranking"];

const numbers = new Intl.NumberFormat("en");

export function StandingsPanel({
  ranking,
  title,
  full,
  param,
  apiQuery,
  first,
  firstChunk,
  total,
  outOf,
  bonuses,
  empty,
}: {
  ranking: Ranking;
  title: string;
  /** The list on its own page, with more columns. */
  full: string;
  /** This list's page in the address. */
  param: string;
  /** What the API takes for this board, without the paging. */
  apiQuery: Record<string, string | undefined>;
  /** The chunk the page asked for falls in, from the server; undefined when it couldn't be loaded. */
  first: Standing[] | undefined;
  firstChunk: number;
  total: number;
  /** What completions are counted out of. */
  outOf: number;
  bonuses: boolean;
  empty: string;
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
    ranking,
    apiQuery,
    first,
    firstChunk,
    total,
    pageSize: PAGE_SIZE,
    param,
    path: "/leaderboards",
  });

  const byPoints = ranking === "points";
  const unit = bonuses ? "bonuses" : "maps";
  const leadingPoints = page === 1 ? (shown?.[0]?.points ?? 0) : 0;
  return (
    <RankPanel
      title={title}
      icon={byPoints ? Crown : CircleCheckBig}
      href={full}
      className="min-w-0"
      standings={shown}
      first={(page - 1) * PAGE_SIZE + 1}
      empty={
        !shown
          ? failed
            ? "This list couldn't be loaded. Try again in a moment."
            : "Loading…"
          : empty
      }
      unit={
        byPoints
          ? "points"
          : outOf > 0
            ? `of ${numbers.format(outOf)} ${unit}`
            : unit
      }
      podiumValue={(standing) =>
        numbers.format(byPoints ? standing.points : standing.completed)
      }
      share={(standing) =>
        byPoints
          ? leadingPoints > 0
            ? standing.points / leadingPoints
            : undefined
          : outOf > 0
            ? standing.completed / outOf
            : undefined
      }
      value={(standing) =>
        byPoints ? (
          numbers.format(standing.points)
        ) : (
          <>
            {numbers.format(standing.completed)}
            {outOf > 0 && (
              <span className="text-text-subtle font-normal">
                /{numbers.format(outOf)}
              </span>
            )}
          </>
        )
      }
      barClassName={byPoints ? undefined : "bg-success"}
      footer={
        total > PAGE_SIZE && (
          <div
            onClickCapture={onPagerClick}
            onSubmitCapture={onPagerSubmit}
            className="border-border border-t px-4 py-2"
          >
            <Pager
              page={page}
              pageCount={pageCount}
              total={total}
              noun={total === 1 ? "player" : "players"}
              href={pageHref}
              param={param}
            />
          </div>
        )
      }
    />
  );
}
