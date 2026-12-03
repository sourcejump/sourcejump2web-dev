"use client";

import type { Schemas } from "@/api/client";
import { ChartPanel } from "@/ui/ChartPanel";
import { LineChart } from "@/ui/LineChart";
import { Segmented } from "@/ui/Segmented";
import { useChartRange } from "@/ui/useChartPreference";

type Range = Schemas["TotalsRange"];
type Totals = Partial<Record<Range, Schemas["PlayerTotals"]>>;

const chartId = "player-history";
const ranges = [
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
  { value: "all", label: "All time" },
] as const;
const count = new Intl.NumberFormat("en");
const dates = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const months = new Intl.DateTimeFormat("en", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function endOfBucket(day: string, days: number) {
  const end = new Date(day);
  end.setUTCDate(end.getUTCDate() + days - 1);
  return end;
}

export function PlayerHistory({ totals }: { totals: Totals }) {
  const options = ranges.filter(({ value }) => totals[value]);
  const { range, setRange, active, setActive } = useChartRange(
    chartId,
    options,
    totals.all ? "all" : (options[0]?.value ?? "all"),
  );
  if (!options.length) return null;
  const series = totals[range];
  const points = series?.points ?? [];
  const days = series?.bucket_days ?? 1;
  const shown = active === null ? points.at(-1) : points[active];
  const first = points[0];
  const last = points.at(-1);
  const tick = range === "all" ? months : dates;
  const selectedDate = shown
    ? dates
        .formatRange(new Date(shown.day), endOfBucket(shown.day, days))
        .replace(/\s+/g, " ")
    : null;

  return (
    <ChartPanel
      id={chartId}
      title="Player history"
      collapsedSummary={
        last && (
          <span>
            <strong className="text-accent">
              {count.format(last.players)}
            </strong>{" "}
            {last.players === 1 ? "player" : "players"} with a time
          </span>
        )
      }
    >
      <div className="flex flex-col @xl:flex-row">
        <div className="min-w-0 flex-1 px-3 pt-2.5 pb-2">
          {first && last && points.length > 1 ? (
            <>
              <LineChart
                key={range}
                label="Cumulative players with a recorded time. Use arrow keys to read each point."
                points={points.map(({ day, players }) => ({
                  x: Date.parse(day),
                  y: players,
                }))}
                active={active}
                onActive={setActive}
                formatValue={(value) => count.format(value)}
                size="xs"
              />
              <div
                aria-hidden
                className="text-text-muted flex justify-between gap-2 pl-12 text-xs tabular-nums"
              >
                <span>{tick.format(new Date(first.day))}</span>
                <span>{tick.format(endOfBucket(last.day, days))}</span>
              </div>
            </>
          ) : (
            <p className="text-text-muted py-2 text-xs">
              Not enough history for this range
            </p>
          )}
        </div>
        <div className="border-border flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t px-3 py-2 @xl:w-56 @xl:shrink-0 @xl:flex-col @xl:items-start @xl:border-t-0 @xl:border-l @xl:py-3">
          <p
            aria-live="polite"
            className="text-text-muted flex min-w-0 flex-col text-xs tabular-nums"
          >
            {shown && (
              <>
                <span className="flex items-baseline gap-1.5">
                  <span className="text-text text-xl font-semibold">
                    {count.format(shown.players)}
                  </span>
                  <span>
                    players
                    <span className="sr-only @xl:not-sr-only">
                      {" "}
                      with a time
                    </span>
                  </span>
                </span>
                <span>{selectedDate}</span>
              </>
            )}
          </p>
          {options.length > 1 && (
            <Segmented
              label="Player history range"
              className="[&_button]:px-2"
              options={options}
              value={range}
              onChange={setRange}
            />
          )}
        </div>
      </div>
    </ChartPanel>
  );
}
