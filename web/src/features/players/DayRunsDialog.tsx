"use client";

import { useEffect, useState } from "react";
import { api, type Schemas } from "@/api/client";
import {
  formatDate,
  formatGap,
  formatTime,
  formatUtcTime,
} from "@/features/runs/time";
import { Dialog } from "@/ui/Dialog";
import { Medal } from "@/ui/Medal";
import { ProfileRunCard } from "./ProfileRunCard";
import { RunDialogLoading } from "./RunDialogLoading";
import { WorldRecordLead } from "./WorldRecordLead";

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
        <RunDialogLoading count={count ?? 1} label="Loading runs…" />
      ) : (
        <ol className="grid gap-2">
          {runs.map((run) => {
            const recordTime = run.current_record_time;
            const gap =
              recordTime == null ? run.gapWhenSet : run.time - recordTime;
            const currentRecord = recordTime != null && run.time === recordTime;
            return (
              <ProfileRunCard
                key={run.run_id}
                run={run}
                styleName={styleNames[run.style] ?? run.style}
                record={
                  currentRecord
                    ? "Current world record time"
                    : run.world_record
                      ? "World record when set"
                      : undefined
                }
                placement={
                  run.placement != null && (
                    <span title="Place when set" className="shrink-0">
                      {run.placement <= 3 ? (
                        <Medal placement={run.placement} />
                      ) : (
                        <span className="text-text-muted text-xs font-semibold tabular-nums">
                          #{run.placement}
                        </span>
                      )}
                    </span>
                  )
                }
                finishedAt={
                  <time dateTime={run.finished_at}>
                    {formatUtcTime(run.finished_at)}
                  </time>
                }
                gap={
                  currentRecord || (recordTime == null && run.world_record) ? (
                    <WorldRecordLead
                      map={run.map}
                      style={run.style}
                      track={run.track}
                      time={run.time}
                      parenthesized={false}
                    />
                  ) : gap != null && Math.round(gap * 1000) !== 0 ? (
                    <span
                      className={
                        gap > 0
                          ? "text-danger text-xs tabular-nums"
                          : "text-success text-xs tabular-nums"
                      }
                      title={
                        recordTime == null
                          ? "Gap to the world record when set"
                          : "Gap to current world record"
                      }
                    >
                      {gap < 0 ? `−${formatTime(-gap)}` : formatGap(gap)}
                    </span>
                  ) : undefined
                }
              />
            );
          })}
        </ol>
      )}
    </Dialog>
  );
}
