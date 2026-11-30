// Style, track, era and ranking filters for the standings table.
import type { Schemas } from "@/api/client";
import type { currentStyles } from "@/features/ruleset/styles";
import { ChoiceMenu } from "@/ui/ChoiceMenu";
import { classNames } from "@/ui/classNames";
import { Link } from "@/ui/Link";
import { leaderboardHref, type BoardParams, type Ranking } from "./boardRoute";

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

export function boardHref(board: Board, styles: Styles, ranking: Ranking) {
  return leaderboardHref(
    board.legacy
      ? { view: "legacy" }
      : {
          style: board.style === styles.keys[0] ? undefined : board.style,
          track: board.track === "bonuses" ? board.track : undefined,
        },
    ranking,
  );
}

/** What the API takes for a board. */
export function boardApiQuery(board: Board) {
  return board.legacy
    ? { view: "legacy" as const }
    : { style: board.style, track: board.track, view: "current" as const };
}

export function BoardChoices({
  board,
  styles,
  ranking,
}: {
  board: Board;
  styles: Styles;
  ranking: Ranking;
}) {
  const href = (change: Partial<Board>) =>
    boardHref({ ...board, ...change }, styles, ranking);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ChoiceMenu
        label="Rank by"
        options={[
          {
            value: "points",
            label: "Points",
            href: boardHref(board, styles, "points"),
          },
          {
            value: "completed",
            label: completedLabel(board.track),
            href: boardHref(board, styles, "completed"),
          },
        ]}
        value={ranking}
      />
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
      className="border-border bg-surface flex h-9 items-stretch gap-0.5 rounded-md border p-0.5"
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
              ? "bg-surface-overlay text-text ring-border-strong font-semibold ring-1 ring-inset"
              : "text-text-muted hover:bg-surface-raised hover:text-text",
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

/** The heading of the completions list, which counts maps or bonuses. */
export function completedLabel(track: Track): string {
  return track === "bonuses" ? "Completed bonuses" : "Completed maps";
}
