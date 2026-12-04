"use client";
// A profile's style, track, view and show choice and what it shows: points rank, completed maps and world records in
// that style, then its personal bests or only its world records. Every style's 2.0 main-track first page
// arrives with the profile, so switching styles happens in place; bonuses, world records and the normal
// style's pre-2.0 views load when chosen. The counts are 2.0's in every view.
import { useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  History,
  Map,
  Search,
  Trophy,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { api, type Schemas } from "@/api/client";
import { LegacyBadge } from "@/features/legacy/LegacyBadge";
import {
  LEGACY_STYLE,
  type View,
  ViewMenu,
  viewFrom,
} from "@/features/legacy/views";
import {
  ReplayCell,
  ReplayHeaderCell,
  TIME_BESIDE_REPLAY,
} from "@/features/replays/ReplayLink";
import { RelativeDate } from "@/features/runs/RelativeDate";
import { RunLink } from "@/features/runs/RunLink";
import { formatGap, formatTime } from "@/features/runs/time";
import { displayStyleOrder } from "@/features/ruleset/styleOrder";
import { PlayerActivity } from "./PlayerActivity";
import { loadRuns, RunsDialog, type RunsDialogBoard } from "./RunsDialog";
import { StyleOverview } from "./StyleOverview";
import { TierProgress } from "./TierProgress";
import { WorldRecordLead } from "./WorldRecordLead";
import { WorldRecordsDialog } from "./WorldRecordsDialog";
import {
  defaultPlayerBestOrder,
  nextPlayerBestOrder,
  orderPlayerBests,
  type PlayerBestColumn,
  type PlayerBestOrder,
} from "./playerBestOrder";
import { Badge } from "@/ui/Badge";
import { Card } from "@/ui/Card";
import { classNames } from "@/ui/classNames";
import { CountUp } from "@/ui/CountUp";
import { Input } from "@/ui/Input";
import { ChoiceBar } from "@/ui/ChoiceBar";
import { ChoiceMenu } from "@/ui/ChoiceMenu";
import { Link } from "@/ui/Link";
import { Medal } from "@/ui/Medal";
import { ListFooter } from "@/ui/ListFooter";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/ui/Table";

const PAGE_SIZE = 50;
const numbers = new Intl.NumberFormat("en");
const percent = new Intl.NumberFormat("en", {
  style: "percent",
  maximumFractionDigits: 1,
});
/** The Style and Track menus' choice of every style or every track. */
const ANY = "any";

type Tracks = "main" | "bonuses" | typeof ANY;

export function PlayerStyles({
  player,
  styleOrder,
  styleNames,
  today,
}: {
  player: Schemas["PlayerProfile"];
  /** Today's UTC date, `YYYY-MM-DD`, for the year of activity. */
  today: string;
  /** Style keys in the ruleset's order. */
  styleOrder: string[];
  styleNames: Record<string, string>;
}) {
  const [worldRecordsOpen, setWorldRecordsOpen] = useState(false);
  const params = useSearchParams();
  const q = params.get("q")?.trim() ?? "";
  const hasLegacy = player.legacy_maps > 0;
  const tracksParam = params.get("tracks");
  const tracks: Tracks =
    tracksParam === "bonuses" || tracksParam === ANY ? tracksParam : "main";
  // World records are 2.0 placements, so showing them alone sets aside the pre-2.0 views.
  const records = params.get("show") === "records";
  // The same choices on every profile, as on map pages: any style, every ranked style, then any the ruleset no
  // longer ranks that the player has times in. Styles without times are dimmed.
  const retired = player.styles
    .map((s) => s.style)
    .filter((key) => !styleOrder.includes(key));
  const styleKeys = displayStyleOrder([...styleOrder, ...retired]);
  const summary = (key: string) => player.styles.find((s) => s.style === key);
  const hasTimes = (key: string) =>
    summary(key) !== undefined || (key === LEGACY_STYLE && hasLegacy);
  // A profile opens on the style with the most 2.0 personal bests, whose first page comes with it. Pre-2.0 runs
  // don't count toward that, so they're the pick only for a player with no 2.0 runs.
  const personalBests = (s: Schemas["PlayerStyle"]) =>
    s.completed_maps + s.completed_bonuses;
  const mostPlayed = player.styles.reduce<Schemas["PlayerStyle"] | undefined>(
    (most, s) => (!most || personalBests(s) > personalBests(most) ? s : most),
    undefined,
  )?.style;
  const styleKey =
    [ANY, ...styleKeys].find((key) => key === params.get("style")) ??
    mostPlayed ??
    styleKeys.find(hasTimes) ??
    styleKeys[0];
  if (!styleKey) return null;
  const anyStyle = styleKey === ANY;
  const current = anyStyle ? undefined : summary(styleKey);
  // The cards' numbers: one style's, or across every style.
  const counts = anyStyle ? player.all_styles : current;
  const withViews =
    hasLegacy && styleKey === LEGACY_STYLE && tracks === "main" && !records;
  // 2.0 first (lead, 2026-10-26); a player with no 2.0 runs in the style opens on their pre-2.0 runs.
  const view: View = withViews
    ? viewFrom(params.get("view"), current ? "current" : "legacy")
    : "current";
  const standing =
    tracks === "bonuses" ? current?.bonus_standing : current?.main_standing;
  const bonuses = counts?.completed_bonuses ?? 0;
  const maps = counts?.completed_maps ?? 0;
  const shownTotal =
    tracks === "main" ? maps : tracks === "bonuses" ? bonuses : maps + bonuses;
  const progressStyle = anyStyle
    ? "Any style"
    : (styleNames[styleKey] ?? styleKey);
  const styleName = anyStyle ? "" : `${progressStyle} `;
  // The leaderboards and the map list are per style and kind of track; "any" opens their defaults.
  const boardStyle =
    anyStyle || styleKey === styleOrder[0] ? {} : { style: styleKey };

  // The choice lives in the address, so a view can be shared, but changing it doesn't load a page.
  function choose(choice: {
    style?: string;
    tracks?: Tracks;
    view?: View;
    records?: boolean;
    q?: string;
  }) {
    const url = new URL(window.location.href);
    url.searchParams.set("style", choice.style ?? styleKey ?? LEGACY_STYLE);
    const nextTracks = choice.tracks ?? tracks;
    if (nextTracks === "main") url.searchParams.delete("tracks");
    else url.searchParams.set("tracks", nextTracks);
    if (choice.records ?? records) url.searchParams.set("show", "records");
    else url.searchParams.delete("show");
    if (choice.view) url.searchParams.set("view", choice.view);
    else url.searchParams.delete("view");
    const nextQ = choice.q ?? q;
    if (nextQ) url.searchParams.set("q", nextQ);
    else url.searchParams.delete("q");
    window.history.replaceState(null, "", url);
  }

  return (
    <>
      <div className="grid min-w-0 gap-4 @4xl:grid-cols-5">
        <div className="flex min-w-0 flex-col gap-4 @4xl:col-span-3">
          <section
            aria-label="Player summary"
            className="border-border bg-surface divide-border grid grid-cols-3 divide-x rounded-xl border"
          >
            <Figure
              label="Rank"
              icon={TrendingUp}
              value={standing?.rank ?? null}
              detail={
                anyStyle
                  ? "per style"
                  : standing
                    ? `${numbers.format(standing.points)} points${player.points_draft ? " · draft" : ""}`
                    : undefined
              }
              rank
              href={withQuery(
                "/leaderboards/points",
                view === "legacy"
                  ? { view: "legacy" }
                  : {
                      ...boardStyle,
                      ...(tracks === "bonuses" && { track: "bonuses" }),
                    },
              )}
            />
            <Figure
              label="Maps completed"
              icon={Map}
              value={maps}
              detail={
                bonuses > 0
                  ? `${numbers.format(bonuses)} ${bonuses === 1 ? "bonus" : "bonuses"}`
                  : undefined
              }
              href={withQuery("/maps", {
                player: player.steamid64,
                completed: "yes",
                ...boardStyle,
              })}
            />
            <Figure
              label="World records"
              icon={Trophy}
              value={player.all_styles.world_records}
              gold={player.all_styles.world_records > 0}
              onClick={() => setWorldRecordsOpen(true)}
            />
          </section>
          <PlayerActivity
            player={player.steamid64}
            days={player.activity}
            today={today}
            styleNames={styleNames}
          />
        </div>

        <Card
          role="region"
          aria-labelledby="profile-progress"
          padding="compact"
          className="flex min-w-0 flex-col gap-3 rounded-xl pb-3 @4xl:col-span-2 @4xl:min-h-0 @4xl:contain-size"
        >
          <header className="flex shrink-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2
              id="profile-progress"
              className="font-display text-lg font-bold"
            >
              Map progress
            </h2>
            <span className="text-text-muted text-sm">{progressStyle}</span>
          </header>
          {player.map_count > 0 && (
            <div className="border-border flex shrink-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b pb-2">
              <p className="text-text-muted text-sm tabular-nums">
                <strong className="text-text font-semibold">
                  {numbers.format(maps)}
                </strong>{" "}
                of {numbers.format(player.map_count)} maps
              </p>
              <span className="text-accent-hover text-sm font-semibold tabular-nums">
                {percent.format(maps / player.map_count)} complete
              </span>
            </div>
          )}
          {player.tier_count == null ? (
            <p className="text-text-muted text-sm">
              No tiered maps to show yet.
            </p>
          ) : (
            <TierProgress
              totals={player.maps_by_tier}
              completed={counts?.completed_by_tier ?? []}
              styleName={anyStyle ? "any style" : progressStyle}
              href={(tier, finished) =>
                withQuery("/maps", {
                  player: player.steamid64,
                  completed: finished ? "yes" : "no",
                  tier: String(tier),
                  ...boardStyle,
                })
              }
            />
          )}
          <StyleOverview
            styles={styleKeys.map((key) => {
              const style = summary(key);
              return {
                key,
                name: styleNames[key] ?? key,
                count: style ? personalBests(style) : 0,
              };
            })}
            selected={anyStyle ? undefined : styleKey}
            onSelect={(style) => choose({ style })}
          />
        </Card>
      </div>

      <WorldRecordsDialog
        open={worldRecordsOpen}
        player={player.steamid64}
        total={player.all_styles.world_records}
        styleNames={styleNames}
        onClose={() => setWorldRecordsOpen(false)}
      />

      <section
        aria-labelledby="profile-bests-title"
        className="grid min-w-0 grid-cols-1 gap-3"
      >
        <div className="flex min-w-0 flex-col gap-3 @5xl:flex-row @5xl:items-center">
          <h2
            id="profile-bests-title"
            className="font-display text-xl font-bold"
          >
            Personal bests
          </h2>
          <div className="min-w-0 flex-1">
            <ChoiceBar>
              <ChoiceMenu
                label="Style"
                compact
                options={[
                  { value: ANY, label: "Any" },
                  ...styleKeys.map((key, index) => ({
                    value: key,
                    label: styleNames[key] ?? key,
                    quiet: !hasTimes(key),
                    startsGroup: index === 0,
                  })),
                ]}
                value={styleKey}
                onChange={(style) => choose({ style })}
              />
              <ChoiceMenu
                label="Track"
                compact
                options={[
                  { value: ANY, label: "Any" },
                  { value: "main", label: "Main", startsGroup: true },
                  { value: "bonuses", label: "Bonuses", quiet: bonuses === 0 },
                ]}
                value={tracks}
                onChange={(value) =>
                  choose({
                    tracks:
                      value === "bonuses" || value === ANY ? value : "main",
                  })
                }
              />
              <ChoiceMenu
                label="Show"
                compact
                options={[
                  { value: "all", label: "All runs" },
                  {
                    value: "records",
                    label: "World records",
                    quiet: !counts?.world_records,
                  },
                ]}
                value={records ? "records" : "all"}
                onChange={(value) => choose({ records: value === "records" })}
              />
              <ViewMenu
                value={view}
                available={withViews}
                compact
                onChange={(next) => choose({ view: next })}
              />
              <PersonalBestSearch
                q={q}
                onSearch={(next) => choose({ q: next })}
                className="w-full @2xl:ml-auto @2xl:w-56"
              />
            </ChoiceBar>
          </div>
        </div>

        {records && !counts?.world_records ? (
          <p className="text-text-muted">No {styleName}world records yet.</p>
        ) : view === "current" && !shownTotal ? (
          <p className="text-text-muted">
            No {styleName}personal bests
            {tracks === "main"
              ? " on main tracks"
              : tracks === "bonuses"
                ? " on bonuses"
                : ""}{" "}
            yet.
          </p>
        ) : (
          <PersonalBests
            key={`${styleKey}-${tracks}-${view}-${records}-${q}`}
            steamid64={player.steamid64}
            style={anyStyle ? undefined : styleKey}
            styleName={(key) => styleNames[key] ?? key}
            tracks={tracks === ANY ? undefined : tracks}
            view={view}
            records={records}
            q={q}
            first={
              view === "current" &&
              tracks === "main" &&
              current &&
              !records &&
              !q
                ? {
                    personal_bests: current.personal_bests,
                    next_cursor: current.next_cursor,
                  }
                : undefined
            }
          />
        )}
      </section>
    </>
  );
}

/** A path with a query string, leaving out unset values, and the "?" when there's nothing to ask. */
function withQuery(
  path: string,
  query: Record<string, string | false | undefined>,
): string {
  const text = new URLSearchParams(
    Object.entries(query).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  ).toString();
  return text ? `${path}?${text}` : path;
}

/** One of the style card's figures: a label over a number, with a short detail beside it, opening what it
 * counts. `null` shows a dash. */
function Figure({
  label,
  value,
  icon: Icon,
  detail,
  rank = false,
  gold = false,
  href,
  onClick,
}: {
  label: string;
  value: number | null;
  icon: LucideIcon;
  detail?: string;
  rank?: boolean;
  gold?: boolean;
} & (
  { href: string; onClick?: never } | { href?: never; onClick: () => void }
)) {
  const content = (
    <>
      <span className="text-text-muted max-compact:min-h-8 max-compact:items-start flex min-h-5 items-center gap-1.5 text-xs font-medium">
        <Icon
          aria-hidden
          className={classNames(
            "hidden size-3.5 shrink-0 sm:block",
            gold && "text-gold",
          )}
        />
        {label}
      </span>
      <span
        className={classNames(
          "font-display text-2xl leading-none font-bold tabular-nums",
          gold
            ? "text-gold"
            : rank && value != null
              ? "text-accent-hover"
              : "text-text",
        )}
      >
        {rank && value != null && "#"}
        {value == null ? "–" : <CountUp value={value} />}
      </span>
      {detail && (
        <span className="text-text-muted min-w-0 text-xs">{detail}</span>
      )}
    </>
  );
  const className =
    "hover:bg-surface-raised flex min-w-0 flex-col items-start gap-1.5 p-3 text-left transition-colors first:rounded-l-xl last:rounded-r-xl sm:px-4 focus-visible:-outline-offset-2";
  return href ? (
    <Link href={href} className={className}>
      {content}
    </Link>
  ) : (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onClick}
      className={className}
    >
      {content}
    </button>
  );
}

/** Long enough to skip the keystrokes in the middle of a word, short enough to feel like it follows along. */
const SEARCH_PAUSE_MS = 300;

/** Searches the personal bests below by map name once typing pauses, as the Maps page's search does. */
function PersonalBestSearch({
  q,
  onSearch,
  className,
}: {
  q: string;
  onSearch: (q: string) => void;
  className?: string;
}) {
  const [value, setValue] = useState(q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <form
      role="search"
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        clearTimeout(timer.current);
        onSearch(value.trim());
      }}
    >
      <Input
        icon={Search}
        type="search"
        value={value}
        onChange={(event) => {
          const text = event.target.value;
          setValue(text);
          clearTimeout(timer.current);
          timer.current = setTimeout(
            () => onSearch(text.trim()),
            SEARCH_PAUSE_MS,
          );
        }}
        placeholder="Search maps"
        aria-label="Search this player's personal bests by map"
        size="sm"
      />
    </form>
  );
}

function SortHeader({
  column,
  label,
  order,
  onSort,
  numeric = false,
  className,
}: {
  column: PlayerBestColumn;
  label: string;
  order: PlayerBestOrder;
  onSort: (column: PlayerBestColumn) => void;
  numeric?: boolean;
  className?: string;
}) {
  const active =
    order.column === column &&
    (order.column !== defaultPlayerBestOrder.column ||
      order.direction !== defaultPlayerBestOrder.direction);
  const Arrow = order.direction === "desc" ? ArrowDown : ArrowUp;
  return (
    <TableHeaderCell
      numeric={numeric}
      className={className}
      aria-sort={
        order.column === column
          ? order.direction === "asc"
            ? "ascending"
            : "descending"
          : "none"
      }
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={classNames(
          "hover:text-text focus-visible:outline-accent inline-flex h-8 items-center gap-1 rounded-sm focus-visible:outline",
          numeric && "ml-auto",
        )}
      >
        {label}
        {active && <Arrow aria-hidden className="text-text size-3.5" />}
      </button>
    </TableHeaderCell>
  );
}

/** Give it a `key` per style, tracks, view and show choice, so switching starts again from the top. */
function PersonalBests({
  steamid64,
  style,
  styleName,
  tracks,
  view,
  records,
  q,
  first,
}: {
  steamid64: string;
  /** Left out for every style, listed most recently finished first. */
  style: string | undefined;
  styleName: (key: string) => string;
  /** Left out for main tracks and bonuses together. */
  tracks: "main" | "bonuses" | undefined;
  view: View;
  /** World records alone. */
  records: boolean;
  /** A map name search; empty for every map. */
  q: string;
  /** The first page when it came with the profile; left out, it's loaded here. */
  first?: Pick<Schemas["PersonalBestPage"], "personal_bests" | "next_cursor">;
}) {
  const [initialPage] = useState(first);
  const [result, setResult] = useState<
    { rows: Schemas["PersonalBest"][]; failed: boolean } | undefined
  >(() =>
    initialPage && !initialPage.next_cursor
      ? { rows: initialPage.personal_bests, failed: false }
      : undefined,
  );
  const [attempt, setAttempt] = useState(0);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [runsOf, setRunsOf] = useState<RunsDialogBoard>();
  const [sort, setSort] = useState<PlayerBestOrder>(defaultPlayerBestOrder);
  const runsBoard = (pb: Schemas["PersonalBest"]): RunsDialogBoard => ({
    map: pb.map,
    style: pb.style,
    styleName: styleName(pb.style),
    track: pb.track,
    runs: pb.runs,
  });

  useEffect(() => {
    if (initialPage && !initialPage.next_cursor) return;
    const controller = new AbortController();

    async function loadRankedBests() {
      const rows = [...(initialPage?.personal_bests ?? [])];
      let cursor = initialPage?.next_cursor;
      try {
        do {
          const { data } = await api.GET(
            "/v1/players/{player}/personal-bests",
            {
              params: {
                path: { player: steamid64 },
                query: {
                  style,
                  tracks,
                  view,
                  records: records || undefined,
                  q: q || undefined,
                  limit: 100,
                  cursor,
                },
              },
              signal: controller.signal,
            },
          );
          if (controller.signal.aborted) return;
          if (!data) {
            setResult({ rows, failed: true });
            return;
          }
          rows.push(...data.personal_bests);
          cursor = data.next_cursor;
        } while (cursor);
        setResult({ rows, failed: false });
      } catch {
        if (!controller.signal.aborted) setResult({ rows, failed: true });
      }
    }

    void loadRankedBests();
    return () => controller.abort();
  }, [initialPage, attempt, steamid64, style, tracks, view, records, q]);

  function sortBy(column: PlayerBestColumn) {
    setSort(nextPlayerBestOrder(sort, column));
    setVisibleCount(PAGE_SIZE);
  }

  if (!result) {
    return (
      <p className="text-text-muted text-sm" role="status">
        Loading personal bests…
      </p>
    );
  }

  const { rows: personalBests, failed } = result;
  const shown = orderPlayerBests(personalBests, sort, styleName).slice(
    0,
    visibleCount,
  );
  const count = personalBests.length;
  const kind = records ? "world record" : "personal best";
  const hasMore = shown.length < count;
  const error = failed && (
    <p
      className="text-danger flex flex-wrap items-center gap-x-2 text-sm"
      role="alert"
    >
      {count > 0
        ? "Couldn’t load every result. Only the loaded runs are shown."
        : "Personal bests couldn’t be loaded."}
      <button
        type="button"
        onClick={() => {
          setResult(undefined);
          setAttempt((current) => current + 1);
        }}
        className="text-text underline underline-offset-2"
      >
        Retry
      </button>
    </p>
  );
  if (failed && !count) return error;
  // World records count bonuses with main tracks, so one kind of track can have none while the count doesn't.
  if (personalBests.length === 0) {
    if (q) {
      return <p className="text-text-muted">No maps match “{q}”.</p>;
    }
    return (
      <p className="text-text-muted">
        None
        {tracks === "main"
          ? " on main tracks"
          : tracks === "bonuses"
            ? " on bonuses"
            : ""}{" "}
        yet.
      </p>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {error}
      <Table
        aria-label="Personal bests"
        className="max-sm:[&_td]:px-1 sm:@max-3xl:[&_td]:px-3 max-sm:[&_th]:px-1 sm:@max-3xl:[&_th]:px-3"
      >
        <TableHead>
          <tr>
            <SortHeader
              column="place"
              label="Place"
              order={sort}
              onSort={sortBy}
              className="w-16 max-sm:w-10"
            />
            <SortHeader column="map" label="Map" order={sort} onSort={sortBy} />
            {/* A phone leaves out the style and the date, so the time shows without scrolling sideways. */}
            {!style && (
              <SortHeader
                column="style"
                label="Style"
                order={sort}
                onSort={sortBy}
                className="hidden sm:table-cell"
              />
            )}
            <SortHeader
              column="runs"
              label="Runs"
              order={sort}
              onSort={sortBy}
              className="w-20 max-sm:w-11"
            />
            <SortHeader
              column="time"
              label="Time"
              order={sort}
              onSort={sortBy}
              numeric
              className={TIME_BESIDE_REPLAY}
            />
            <ReplayHeaderCell />
            <SortHeader
              column="date"
              label="Date"
              order={sort}
              onSort={sortBy}
              numeric
              className="hidden sm:table-cell"
            />
          </tr>
        </TableHead>
        <TableBody>
          {shown.map((pb, index) => (
            <TableRow
              key={`${pb.legacy ? "pre" : "run"}-${pb.run_id}`}
              highlight={pb.rank === 1}
              className="motion-enter"
              // Rows loaded by "Show more" stagger from the first new one, not from the top.
              style={
                {
                  "--motion-delay": `${Math.min(index % PAGE_SIZE, 12) * 20}ms`,
                } as CSSProperties
              }
            >
              <TableCell>
                {/* A legacy run has no 2.0 placement. */}
                {pb.rank == null ? (
                  <span className="text-text-muted inline-flex size-6 justify-center">
                    –
                  </span>
                ) : (
                  <Medal placement={pb.rank} />
                )}
              </TableCell>
              <TableCell>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="inline-flex max-w-full min-w-0 items-center gap-2">
                    <Link
                      href={
                        pb.legacy
                          ? `/maps/${pb.map}?style=${pb.style}&view=legacy`
                          : `/maps/${pb.map}?style=${pb.style}${pb.track > 0 ? `&track=${pb.track}` : ""}`
                      }
                      className="hover:text-accent compact:max-w-28 max-w-22 min-w-0 truncate leading-5 sm:max-w-none"
                    >
                      {pb.map}
                    </Link>
                    {pb.rank === 1 && (
                      <Badge tone="accent" className="shrink-0">
                        WR
                      </Badge>
                    )}
                  </span>
                  {pb.track > 0 && <Badge>Bonus {pb.track}</Badge>}
                  {pb.legacy && <LegacyBadge />}
                </span>
              </TableCell>
              {!style && (
                <TableCell className="text-text-muted hidden sm:table-cell">
                  {styleName(pb.style)}
                </TableCell>
              )}
              <TableCell>
                {/* Only boards with runs besides the personal best have more to show. */}
                {pb.runs > 1 && (
                  <button
                    type="button"
                    // Loading starts on the way to the click, so the dialog usually opens with its runs.
                    onPointerEnter={() =>
                      void loadRuns(steamid64, runsBoard(pb))
                    }
                    onFocus={() => void loadRuns(steamid64, runsBoard(pb))}
                    onClick={() => setRunsOf(runsBoard(pb))}
                    aria-label={`${pb.runs} runs on ${pb.map}`}
                    className="text-text-muted hover:text-accent hover:border-border hover:bg-surface-raised inline-flex items-center gap-1 rounded-sm border border-transparent px-1.5 py-0.5 text-xs tabular-nums transition-colors duration-(--duration-fast) max-sm:px-0.5"
                  >
                    <History aria-hidden className="size-3.5" />
                    {pb.runs}
                  </button>
                )}
              </TableCell>
              <TableCell numeric className={TIME_BESIDE_REPLAY}>
                <span className="inline-flex flex-col items-end sm:flex-row sm:items-baseline sm:gap-1">
                  {/* Legacy runs have no run page: the old site kept no more than this row. */}
                  {pb.legacy ? (
                    formatTime(pb.time)
                  ) : (
                    <RunLink
                      runId={pb.run_id}
                      className={classNames(
                        "inline-flex items-center gap-1 underline-offset-4 hover:underline focus-visible:underline",
                        pb.rank === 1 && "text-gold font-semibold",
                      )}
                    >
                      {pb.rank === 1 && (
                        <>
                          <Trophy aria-hidden className="size-3 shrink-0" />
                          <span className="sr-only">World record </span>
                        </>
                      )}
                      {formatTime(pb.time)}
                    </RunLink>
                  )}
                  {pb.rank === 1 ? (
                    <WorldRecordLead
                      map={pb.map}
                      style={pb.style}
                      track={pb.track}
                      time={pb.time}
                    />
                  ) : pb.world_record_time != null ? (
                    <span
                      className="text-danger text-xs tabular-nums"
                      aria-label={`World record gap ${formatGap(pb.time - pb.world_record_time)}`}
                    >
                      ({formatGap(pb.time - pb.world_record_time)})
                    </span>
                  ) : null}
                </span>
              </TableCell>
              <ReplayCell runId={pb.run_id} hasReplay={pb.has_replay} />
              <TableCell
                numeric
                className="text-text-muted hidden sm:table-cell"
              >
                {pb.finished_at ? <RelativeDate iso={pb.finished_at} /> : "–"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <RunsDialog
        steamid64={steamid64}
        board={runsOf}
        onClose={() => setRunsOf(undefined)}
      />
      <ListFooter
        summary={
          failed
            ? `${shown.length} ${kind}${shown.length === 1 ? "" : "s"} shown`
            : hasMore
              ? `${shown.length} of ${count} ${kind}s`
              : count === 1
                ? `1 ${kind}`
                : `All ${count} ${kind}s`
        }
        onShowMore={
          hasMore ? () => setVisibleCount(visibleCount + PAGE_SIZE) : undefined
        }
      />
    </div>
  );
}
