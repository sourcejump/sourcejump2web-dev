"use client";
// A map page's style, track and view menus, and what they show: the world record, the board's players and runs,
// the WR history and the leaderboard. Every style and track's 2.0 board arrives with the page, so switching them
// happens in place; the normal style's pre-2.0 leaderboards load when chosen. The record and its history are
// 2.0's in every view; the players and runs follow the view.
import { useSearchParams } from "next/navigation";
import type { Schemas } from "@/api/client";
import { formatDate } from "@/features/runs/time";
import { RunLink } from "@/features/runs/RunLink";
import {
  LEGACY_STYLE,
  type View,
  ViewMenu,
  viewFrom,
} from "@/features/legacy/views";
import { formatTime, trackName } from "@/features/runs/time";
import { displayStyleOrder } from "@/features/ruleset/styleOrder";
import { Avatar } from "@/ui/Avatar";
import { Card, Label } from "@/ui/Card";
import { Flag } from "@/ui/Flag";
import { Link } from "@/ui/Link";
import { ChoiceBar } from "@/ui/ChoiceBar";
import { ChoiceMenu } from "@/ui/ChoiceMenu";
import { TierBadge } from "@/ui/TierBadge";
import { Leaderboard } from "./Leaderboard";
import { mapFinishDate } from "./mapBoardOrder";
import { WrHistoryChart } from "./WrHistoryChart";

export function MapBoards({
  map,
  styleOrder,
  styleNames,
  me,
  now,
}: {
  map: Schemas["MapDetail"];
  /** Ranked style keys in display order. */
  styleOrder: string[];
  styleNames: Record<string, string>;
  me: string | undefined;
  now: number;
}) {
  const params = useSearchParams();
  const hasLegacy = map.legacy_players > 0;
  if (map.tracks.length === 0 && !hasLegacy) {
    return (
      <Card className="text-text-muted">
        Nobody has finished this map yet. Times show here once a run is finished
        on a SourceJump server.
      </Card>
    );
  }
  // The same choices on every map (lead, 2026-10-26): every ranked style, and the main track beside any
  // bonuses. Boards nobody has run yet are dimmed, and say so when chosen.
  const tracks = [...new Set([0, ...map.tracks.map((t) => t.track)])].sort(
    (a, b) => a - b,
  );
  const requestedTrack = Number(params.get("track") ?? 0);
  const trackNumber = tracks.includes(requestedTrack) ? requestedTrack : 0;
  const track = map.tracks.find((t) => t.track === trackNumber);
  const retired = map.tracks.flatMap((t) =>
    t.styles.map((s) => s.style).filter((key) => !styleOrder.includes(key)),
  );
  const styleKeys = displayStyleOrder([
    ...new Set([...styleOrder, ...retired]),
  ]);
  const hasRuns = (key: string) =>
    (track?.styles.some((s) => s.style === key) ?? false) ||
    (key === LEGACY_STYLE && trackNumber === 0 && hasLegacy);
  const styleKey =
    styleKeys.find((key) => key === params.get("style")) ??
    styleKeys.find(hasRuns) ??
    styleKeys[0];
  if (!styleKey) return null;
  const board = track?.styles.find((s) => s.style === styleKey);
  const onLegacyBoard =
    hasLegacy && styleKey === LEGACY_STYLE && trackNumber === 0;
  // 2.0 first (lead, 2026-10-26); a board with no 2.0 runs yet opens on its pre-2.0 runs instead of nothing.
  const view: View = onLegacyBoard
    ? viewFrom(params.get("view"), board ? "current" : "legacy")
    : "current";
  const name = (key: string) => styleNames[key] ?? key;
  const totals = boardTotals(map, board, view);

  // The choice lives in the address, so a view can be shared, but changing it doesn't load a page.
  function choose(choice: { style?: string; track?: number; view?: View }) {
    const url = new URL(window.location.href);
    const nextTrack = choice.track ?? trackNumber;
    const nextStyle = choice.style ?? styleKey;
    if (nextStyle) url.searchParams.set("style", nextStyle);
    if (nextTrack === 0) url.searchParams.delete("track");
    else url.searchParams.set("track", String(nextTrack));
    if (choice.view) url.searchParams.set("view", choice.view);
    else url.searchParams.delete("view");
    url.searchParams.delete("page");
    url.searchParams.delete("sort");
    url.searchParams.delete("direction");
    window.history.replaceState(null, "", url);
  }

  return (
    <>
      <ChoiceBar>
        <ChoiceMenu
          label="Style"
          compact
          options={styleKeys.map((key) => ({
            value: key,
            label: name(key),
            quiet: !hasRuns(key),
          }))}
          value={styleKey}
          onChange={(style) => choose({ style })}
        />
        <ChoiceMenu
          label="Track"
          compact
          options={tracks.map((t) => ({
            value: String(t),
            label: trackName(t),
            quiet: !map.tracks.some((known) => known.track === t),
          }))}
          value={String(trackNumber)}
          onChange={(value) => choose({ track: Number(value) })}
        />
        <ViewMenu
          value={view}
          available={onLegacyBoard}
          compact
          onChange={(next) => choose({ view: next })}
        />
        {track &&
          track.track > 0 &&
          track.tier != null &&
          map.tier_count != null && (
            <TierBadge tier={track.tier} tierCount={map.tier_count} />
          )}
      </ChoiceBar>

      <BoardSummary
        record={board?.world_record}
        totals={totals}
        records={
          view === "legacy"
            ? map.legacy_record_history
            : (board?.wr_history ?? [])
        }
        end={
          (view === "legacy" ? map.legacy_last_run_at : map.last_run_at) ??
          undefined
        }
        legacy={view === "legacy"}
        now={now}
      />

      {view === "current" && !board ? (
        <Card className="text-text-muted">
          Nobody has a {name(styleKey)} run on{" "}
          {trackNumber === 0 ? "the main track" : trackName(trackNumber)} yet.
          {onLegacyBoard && " Its pre-2.0 runs are under Runs."}
        </Card>
      ) : (
        <Leaderboard
          key={`${styleKey}-${trackNumber}-${view}`}
          map={map.name}
          style={styleKey}
          track={trackNumber}
          view={view}
          first={
            view === "current" && board
              ? {
                  entries: board.leaderboard,
                  next_cursor: board.next_cursor,
                  total: board.players,
                  world_record_time: board.world_record.time,
                  fastest_time: board.world_record.time,
                }
              : undefined
          }
          me={me}
          now={now}
        />
      )}
    </>
  );
}

/** The players and runs of the board and view shown. Pre-2.0 runs count only in the views that show them. */
function boardTotals(
  map: Schemas["MapDetail"],
  board: Schemas["MapStyle"] | undefined,
  view: View,
): { players: number; runs: number } {
  const current = { players: board?.players ?? 0, runs: board?.runs ?? 0 };
  switch (view) {
    case "current":
      return current;
    case "legacy":
      return { players: map.legacy_players, runs: map.legacy_runs };
    case "all":
      return {
        players: map.all_players,
        runs: current.runs + map.legacy_runs,
      };
  }
}

function BoardSummary({
  record,
  totals,
  records,
  end,
  legacy,
  now,
}: {
  record?: Schemas["WorldRecord"];
  totals: { players: number; runs: number };
  records: Schemas["WrHistoryEntry"][];
  end?: string;
  legacy: boolean;
  now: number;
}) {
  const hasHistory = records.length > 0;
  return (
    <section
      aria-label="World record and board stats"
      className="border-border bg-surface grid min-w-0 overflow-hidden rounded-xl border"
    >
      <div className={hasHistory ? "grid min-w-0 @3xl:grid-cols-3" : undefined}>
        <div className="grid content-between gap-4 p-4 sm:p-5">
          <div className="grid gap-2">
            <Label>World record</Label>
            <p className="font-display text-4xl leading-none font-bold tabular-nums">
              {record ? (
                <RunLink
                  runId={record.run_id}
                  className="text-gold hover:text-accent-hover underline-offset-4 focus-visible:underline"
                >
                  {formatTime(record.time)}
                </RunLink>
              ) : (
                <span className="text-text-muted">–</span>
              )}
            </p>
            {record && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Link
                  href={`/players/${record.player.steamid64}`}
                  className="hover:text-accent-hover flex min-w-0 items-center gap-2 font-semibold"
                >
                  <Avatar
                    name={record.player.name}
                    src={record.player.avatar_url ?? undefined}
                    size="sm"
                  />
                  <span className="truncate">{record.player.name}</span>
                  <Flag code={record.player.country_code} />
                </Link>
                <time
                  dateTime={record.finished_at}
                  title={formatDate(record.finished_at)}
                  className="text-text-muted text-xs"
                >
                  {mapFinishDate(record.finished_at, new Date(now))}
                </time>
              </div>
            )}
          </div>
          <dl className="border-border grid grid-cols-2 gap-4 border-t pt-3">
            <div>
              <dt>
                <Label>Players</Label>
              </dt>
              <dd className="text-xl font-bold tabular-nums">
                {totals.players.toLocaleString("en")}
              </dd>
            </div>
            <div>
              <dt>
                <Label>Runs</Label>
              </dt>
              <dd className="text-xl font-bold tabular-nums">
                {totals.runs.toLocaleString("en")}
              </dd>
            </div>
          </dl>
        </div>
        {hasHistory && (
          <section
            aria-labelledby="map-record-history"
            className="border-border grid min-w-0 border-t @3xl:col-span-2 @3xl:border-t-0 @3xl:border-l"
          >
            <header className="border-border flex min-h-10 flex-wrap content-center items-baseline gap-x-2 gap-y-1 border-b px-3 py-2">
              <h2 id="map-record-history" className="text-sm font-semibold">
                {legacy ? "Pre-2.0 record history" : "WR history"}
              </h2>
              <span className="text-text-muted text-xs tabular-nums">
                <strong className="text-gold font-semibold">
                  {records.length.toLocaleString("en")}
                </strong>{" "}
                {records.length === 1 ? "record" : "records"}
              </span>
            </header>
            <div className="min-w-0 px-3 py-2 sm:px-4">
              <WrHistoryChart records={records} end={end} legacy={legacy} />
            </div>
          </section>
        )}
      </div>
    </section>
  );
}
