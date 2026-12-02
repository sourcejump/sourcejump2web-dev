// Style, track and era filters for the standings table.
import type { Schemas } from "@/api/client";
import type { currentStyles } from "@/features/ruleset/styles";
import { ChoiceMenu } from "@/ui/ChoiceMenu";
import { classNames } from "@/ui/classNames";
import { Link } from "@/ui/Link";
import {
  leaderboardHref,
  DEFAULT_SORT,
  type BoardParams,
  type BoardSort,
} from "./boardRoute";
import type { StandingsQuery } from "./standingsData";

export type Track = Schemas["LeaderboardTrack"];
type Styles = Awaited<ReturnType<typeof currentStyles>>;

export interface Board {
  /** Undefined only when no ruleset is published. */
  style: string | undefined;
  track: Track;
  legacy: boolean;
}

/** The board the address asks for. Pre-2.0 is one style's main tracks, so it overrides the other two. */
export function boardFrom(params: BoardParams, styles: Styles): Board {
  const legacy = params.view === "legacy";
  return {
    legacy,
    track: params.track === "bonuses" && !legacy ? "bonuses" : "main",
    style:
      params.style && styles.keys.includes(params.style) && !legacy
        ? params.style
        : styles.keys[0],
  };
}

export function sortForBoard(board: Board, sort: BoardSort): BoardSort {
  if (sort.column === "records" && (board.legacy || board.track === "bonuses"))
    return DEFAULT_SORT;
  if (
    sort.column === "bonus-records" &&
    (board.legacy || board.track === "main")
  )
    return DEFAULT_SORT;
  return sort;
}

export function boardParams(board: Board, styles: Styles): BoardParams {
  return board.legacy
    ? { view: "legacy" }
    : {
        style: board.style === styles.keys[0] ? undefined : board.style,
        track: board.track === "bonuses" ? board.track : undefined,
      };
}

/** What the API takes for a board. */
export function boardApiQuery(board: Board): StandingsQuery {
  return board.legacy
    ? { view: "legacy" as const }
    : { style: board.style, track: board.track, view: "current" as const };
}

export function BoardChoices({
  board,
  styles,
  sort,
  q,
}: {
  board: Board;
  styles: Styles;
  sort: BoardSort;
  q?: string;
}) {
  const href = (change: Partial<Board>) => {
    const next = { ...board, ...change };
    return leaderboardHref(
      { ...boardParams(next, styles), q },
      sortForBoard(next, sort),
    );
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Pre-2.0 records are one style's main tracks, so the style menu keeps the others in place but off. */}
      <ChoiceMenu
        label="Style"
        options={styles.keys.map((key) => ({
          value: key,
          label: styles.name(key),
          href: href({ style: key }),
          disabled: board.legacy && key !== styles.keys[0],
        }))}
        value={board.style ?? ""}
      />
      <Segment
        label="Track"
        options={[
          {
            href: href({ track: "main", legacy: false }),
            label: "Main",
            current: board.track === "main" && !board.legacy,
          },
          // Pre-2.0 has no bonuses, so this switches back to 2.0 as well.
          {
            href: href({ track: "bonuses", legacy: false }),
            label: "Bonuses",
            current: board.track === "bonuses",
          },
        ]}
      />
      <Segment
        label="Records"
        options={[
          {
            href: href({ legacy: false }),
            label: "2.0",
            current: !board.legacy,
          },
          {
            href: href({ legacy: true }),
            label: "Pre-2.0",
            current: board.legacy,
          },
        ]}
      />
    </div>
  );
}

/** A pair of linked options in one pill, the chosen one raised with an accent dot. Sized to match ChoiceMenu. */
function Segment({
  label,
  options,
}: {
  label: string;
  options: { href: string; label: string; current: boolean }[];
}) {
  return (
    <nav
      aria-label={label}
      className="border-border bg-bg flex h-8 items-stretch gap-0.5 rounded-md border p-0.5 sm:h-9"
    >
      {options.map((option) => (
        <Link
          key={option.label}
          href={option.href}
          scroll={false}
          aria-current={option.current ? "page" : undefined}
          className={classNames(
            "flex flex-1 items-center justify-center gap-1.5 rounded-sm px-3 text-sm whitespace-nowrap transition-colors duration-(--duration-fast)",
            option.current
              ? "bg-surface-raised text-text ring-border-strong font-semibold ring-1 ring-inset"
              : "text-text-muted hover:bg-text/6 hover:text-text",
          )}
        >
          {option.current && (
            <span aria-hidden className="bg-accent size-1.5 rounded-full" />
          )}
          {option.label}
        </Link>
      ))}
    </nav>
  );
}
