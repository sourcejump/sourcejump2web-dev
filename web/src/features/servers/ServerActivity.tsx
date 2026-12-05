"use client";

import type { Schemas } from "@/api/client";
import { ChartPanel } from "@/ui/ChartPanel";
import { classNames } from "@/ui/classNames";
import { LineChart } from "@/ui/LineChart";
import { Segmented } from "@/ui/Segmented";
import { useChartRange } from "@/ui/useChartPreference";

type Range = Schemas["ActivityRange"];

const chartId = "server-activity";
const ranges = [
  { value: "day", label: "24h" },
  { value: "week", label: "7d" },
  { value: "month", label: "30d" },
  { value: "year", label: "1y" },
] as const;

const time = new Intl.DateTimeFormat("en", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC",
});
const day = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const date = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});

export function ServerActivity({
  activity,
  servers,
  snapshotLabel = "Online now",
}: {
  activity: Partial<Record<Range, Schemas["ServerActivity"]>>;
  servers: Schemas["ListedServer"][];
  snapshotLabel?: string;
}) {
  const options = ranges.filter(({ value }) => activity[value]);
  const { range, setRange, active, setActive } = useChartRange(
    chartId,
    options,
    options[0]?.value ?? "day",
  );
  const current = activity[range];
  const usesPeaks = current?.points.some(
    (point) => point.peak_players !== undefined,
  );
  const points = (current?.points ?? []).flatMap((point) => {
    const players = usesPeaks ? point.peak_players : point.players;
    return players == null
      ? []
      : [{ at: point.at, servers: point.servers, players }];
  });
  const first = points[0];
  const last = points.at(-1);
  const shown = active == null ? undefined : points[active];
  const online = servers.filter((server) => server.online);
  const players = online.reduce((total, server) => total + server.players, 0);
  const occupancyColor = players > 0 ? "text-success" : "text-danger";
  const onlineColor = online.length > 0 ? "text-success" : "text-danger";
  const onlineLabel = online.length === 1 ? "server online" : "servers online";
  const label = ranges.find(({ value }) => value === range)?.label;

  return (
    <ChartPanel
      id={chartId}
      title="Server activity"
      collapsedSummary={
        <>
          <span>
            <strong className={occupancyColor}>{players}</strong> playing
          </span>
          <span>
            <strong className={onlineColor}>{online.length}</strong>{" "}
            {onlineLabel}
          </span>
        </>
      }
      controls={
        options.length > 1 && (
          <Segmented
            label="Server activity range"
            options={options}
            value={range}
            onChange={setRange}
          />
        )
      }
    >
      <div className="px-3 pt-1.5 pb-2">
        {first && last && points.length > 1 ? (
          <>
            <LineChart
              key={range}
              size="xs"
              variant="activity"
              label={`${usesPeaks ? "Peak" : "Average"} players online over ${label}. Use the arrow keys to read each point.`}
              points={points.map((point) => ({
                x: Date.parse(point.at),
                y: point.players,
              }))}
              active={active}
              onActive={setActive}
              formatValue={(value) => String(Math.round(value))}
            />
            <div
              aria-hidden
              className="text-text-muted pl-9 text-xs tabular-nums"
            >
              <div className="relative flex justify-between gap-2">
                <span>{edge(first.at, range)}</span>
                <span className="absolute left-1/2 hidden -translate-x-1/2 @lg:inline">
                  {edge(points[Math.floor(points.length / 2)]!.at, range)}
                </span>
                <span>{edge(last.at, range)}</span>
              </div>
            </div>
          </>
        ) : (
          <p className="text-text-muted py-2 text-xs">
            No activity history available.
          </p>
        )}
      </div>
      <div
        aria-live="polite"
        className="border-border text-text-muted flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t px-3 py-2 text-xs tabular-nums"
      >
        <span>
          {shown && current
            ? when(shown.at, current.bucket_minutes)
            : snapshotLabel}
        </span>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span>
            <strong
              className={classNames(
                "text-sm font-semibold",
                shown ? "text-text" : occupancyColor,
              )}
            >
              {shown?.players ?? players}
            </strong>{" "}
            {shown ? (usesPeaks ? "peak players" : "avg. players") : "playing"}
          </span>
          <span>
            <strong
              className={classNames(
                "text-sm font-semibold",
                shown ? "text-text" : onlineColor,
              )}
            >
              {shown?.servers ?? online.length}
            </strong>{" "}
            {shown ? "servers reporting" : onlineLabel}
          </span>
        </div>
      </div>
    </ChartPanel>
  );
}

function when(at: string, minutes: number): string {
  const start = new Date(at);
  if (minutes >= 1440) return date.format(start);
  const end = new Date(start.getTime() + minutes * 60_000);
  return `${day.format(start)}, ${time.format(start)}–${time.format(end)} UTC`;
}

function edge(at: string, range: Range): string {
  const start = new Date(at);
  if (range === "day") return `${time.format(start)} UTC`;
  return range === "year" ? date.format(start) : day.format(start);
}
