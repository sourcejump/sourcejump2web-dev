"use client";

import { ArrowUpRight, LoaderCircle, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { api, type Schemas } from "@/api/client";
import {
  formatDate,
  formatGap,
  formatTime,
  trackName,
} from "@/features/runs/time";
import { Badge } from "@/ui/Badge";
import { classNames } from "@/ui/classNames";
import { Dialog } from "@/ui/Dialog";
import { Link } from "@/ui/Link";
import { Medal } from "@/ui/Medal";

const utcTime = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

const rowLayout =
  "bg-surface-raised grid items-start gap-x-3 gap-y-1 rounded-md border px-3 py-2.5";
const rowColumns = { gridTemplateColumns: "minmax(0, 1fr) auto" };
const placeholder =
  "bg-border-strong block rounded-sm motion-safe:motion-skeleton";

export type ActivityDay = { day: string; count: number };
type DayRun = Schemas["PlayerDayRun"] & { gapWhenSet?: number | null };
const loaded = new Map<string, { at: number; runs: Promise<DayRun[]> }>();
let dayEndpointUnavailable = false;
let warming = false;

async function loadActivityFeedDay(player: string, day: string) {
  async function read(query: {
    limit: number;
    offset?: number;
    cursor?: string;
  }) {
    const { data } = await api.GET("/v1/runs", { params: { query } });
    if (!data) throw new Error("Activity feed unavailable");
    return data;
  }

  let page = await read({ limit: 100 });
  const last = page.runs.at(-1);
  if (last && last.finished_at.slice(0, 10) > day) {
    let start = page.runs.length;
    let end = page.total ?? start;
    while (start < end) {
      const offsets = [
        ...new Set(
          [1, 2, 3].map(
            (part) => start + Math.floor(((end - start) * part) / 4),
          ),
        ),
      ];
      const probes = await Promise.all(
        offsets.map((offset) => read({ limit: 1, offset })),
      );
      for (const [index, offset] of offsets.entries()) {
        const run = probes[index]?.runs[0];
        if (run && run.finished_at.slice(0, 10) > day) start = offset + 1;
        else {
          end = offset;
          break;
        }
      }
    }
    page = await read({ limit: 100, offset: start });
  }

  const matches: DayRun[] = [];
  for (;;) {
    for (const run of page.runs) {
      const date = run.finished_at.slice(0, 10);
      if (date < day) return matches;
      if (date === day && run.player.steamid64 === player) {
        matches.push({ ...run, gapWhenSet: run.gap });
      }
    }
    if (!page.next_cursor) return matches;
    page = await read({ limit: 100, cursor: page.next_cursor });
  }
}

async function fetchDay(player: string, day: string) {
  if (dayEndpointUnavailable) {
    return loadActivityFeedDay(player, day);
  }
  const { data, response } = await api.GET("/v1/players/{player}/runs/by-day", {
    params: { path: { player }, query: { day } },
  });
  if (data) return data;
  if (response.status === 404) {
    // The website preview can deploy before the API adds the day endpoint.
    dayEndpointUnavailable = true;
    return loadActivityFeedDay(player, day);
  }
  throw new Error("Daily runs unavailable");
}

function loadDay(player: string, day: string) {
  const key = `${player}/${day}`;
  const kept = loaded.get(key);
  if (kept && Date.now() - kept.at < 60_000) return kept.runs;

  const runs = fetchDay(player, day);
  loaded.set(key, { at: Date.now(), runs });
  void runs.catch(() => {
    if (loaded.get(key)?.runs === runs) loaded.delete(key);
  });
  if (loaded.size > 32) {
    const oldest = loaded.keys().next().value;
    if (oldest !== undefined) loaded.delete(oldest);
  }
  return runs;
}

export function DayRunsDialog({
  player,
  selection,
  hover,
  styleNames,
  onClose,
}: {
  player: string;
  selection: ActivityDay | undefined;
  hover: ActivityDay | undefined;
  styleNames: Record<string, string>;
  onClose: () => void;
}) {
  const [result, setResult] = useState<{
    day: string;
    runs: DayRun[] | null;
  }>();
  const [attempt, setAttempt] = useState(0);
  const day = selection?.day;
  const count = selection?.count;
  const runs = result?.day === day ? result?.runs : undefined;

  useEffect(() => {
    if (day || !hover?.count) return;
    const timer = setTimeout(() => {
      if (warming) return;
      warming = true;
      void loadDay(player, hover.day).then(
        () => {
          warming = false;
        },
        () => {
          warming = false;
        },
      );
    }, 350);
    return () => clearTimeout(timer);
  }, [day, hover, player]);

  useEffect(() => {
    if (!day || !count) return;
    let current = true;
    void loadDay(player, day).then(
      (rows) => {
        if (current) setResult({ day, runs: rows });
      },
      () => {
        if (current) setResult({ day, runs: null });
      },
    );
    return () => {
      current = false;
    };
  }, [attempt, count, day, player]);

  const total = runs?.length ?? count;
  return (
    <Dialog
      scrollBody
      open={day !== undefined}
      onClose={onClose}
      title={
        day && (
          <span className="flex flex-col">
            {formatDate(`${day}T00:00:00Z`)}
            <span className="text-accent-hover text-sm font-medium">
              {total} {total === 1 ? "run" : "runs"} · UTC
            </span>
          </span>
        )
      }
    >
      {count === 0 || runs?.length === 0 ? (
        <p className="text-text-muted text-sm">No runs on this day.</p>
      ) : runs === null ? (
        <p className="text-danger text-sm" role="alert">
          Runs couldn’t be loaded.{" "}
          <button
            type="button"
            className="text-text underline underline-offset-2"
            onClick={() => {
              setResult(undefined);
              setAttempt((value) => value + 1);
            }}
          >
            Retry
          </button>
        </p>
      ) : !runs ? (
        <div role="status" className="grid gap-2">
          <p className="text-text-muted flex items-center gap-2 pb-1 text-sm">
            <LoaderCircle
              aria-hidden
              className="text-accent-hover size-4 motion-safe:animate-spin"
            />
            Loading runs…
          </p>
          {Array.from({ length: Math.min(count ?? 1, 4) }, (_, index) => (
            <div
              key={index}
              aria-hidden
              className={classNames(rowLayout, "border-border")}
              style={rowColumns}
            >
              <div className="flex h-6 items-center gap-2">
                <span
                  className={classNames(placeholder, "size-6 rounded-full")}
                />
                <span className={classNames(placeholder, "h-3 w-24")} />
              </div>
              <div className="flex h-5 items-center justify-end">
                <span className={classNames(placeholder, "h-3 w-12")} />
              </div>
              <div className="flex h-4 items-center">
                <span className={classNames(placeholder, "h-2.5 w-28")} />
              </div>
              <div className="flex h-4 items-center justify-end">
                <span className={classNames(placeholder, "h-2.5 w-10")} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <ol className="grid gap-2">
          {runs.map((run) => {
            const recordTime = run.current_record_time;
            const gap =
              recordTime == null ? run.gapWhenSet : run.time - recordTime;
            const currentRecord = recordTime != null && run.time === recordTime;
            return (
              <li key={run.run_id}>
                <Link
                  href={`/runs/${run.run_id}`}
                  style={rowColumns}
                  className={classNames(
                    rowLayout,
                    "group",
                    run.world_record
                      ? "border-warning/35 hover:border-warning/65 focus-visible:border-warning/65"
                      : "border-border hover:border-border-strong",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {run.placement != null && (
                      <span title="Place when set" className="shrink-0">
                        {run.placement <= 3 ? (
                          <Medal placement={run.placement} />
                        ) : (
                          <span className="text-text-muted text-xs font-semibold tabular-nums">
                            #{run.placement}
                          </span>
                        )}
                      </span>
                    )}
                    <span className="group-hover:text-accent-hover min-w-0 truncate text-sm font-semibold">
                      {run.map}
                    </span>
                    <ArrowUpRight
                      aria-hidden
                      className="text-text-muted size-3 shrink-0"
                    />
                  </span>
                  <span className="text-right text-sm font-bold tabular-nums">
                    {formatTime(run.time)}
                  </span>
                  <span className="text-text-muted flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span>
                      {styleNames[run.style] ?? run.style} ·{" "}
                      {trackName(run.track)}
                    </span>
                    <time dateTime={run.finished_at}>
                      {utcTime.format(new Date(run.finished_at))}
                    </time>
                  </span>
                  <span className="flex items-center justify-end gap-1.5 text-xs tabular-nums">
                    {gap != null && !currentRecord && (
                      <span
                        className={gap > 0 ? "text-danger" : "text-success"}
                        title={
                          recordTime == null
                            ? "Gap to the world record when set"
                            : "Gap to current world record"
                        }
                      >
                        {formatGap(gap)}
                      </span>
                    )}
                    {(currentRecord || run.world_record) && (
                      <Badge
                        tone={currentRecord ? "accent" : "warning"}
                        title={
                          currentRecord
                            ? "Current world record time"
                            : "World record when set"
                        }
                      >
                        <Trophy aria-hidden />
                        WR
                      </Badge>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </Dialog>
  );
}
