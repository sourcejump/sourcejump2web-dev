"use client";
import type { Schemas } from "@/api/client";
import { ChartPanel } from "@/ui/ChartPanel";
import { LineChart } from "@/ui/LineChart";
import { Segmented } from "@/ui/Segmented";
import { useChartRange } from "@/ui/useChartPreference";

export type TotalsRange = Schemas["TotalsRange"];

export type DailyTotalsData =
  | {
      kind: "players";
      ranges: Partial<Record<TotalsRange, Schemas["PlayerTotals"]>>;
    }
  | {
      kind: "runs";
      ranges: Partial<Record<TotalsRange, Schemas["RunTotals"]>>;
    };

const chartId = "run-history";
const ranges: { value: TotalsRange; label: string }[] = [
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
  { value: "all", label: "All time" },
];

// UTC, like every date on the site, so the server and the visitor render the same text.
const day = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const date = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const count = new Intl.NumberFormat("en");
// Axis labels sit in a narrow column, so thousands are shortened: "6K".
const axis = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});

interface Point {
  day: string;
  y: number;
  y2: number;
}

export function DailyTotalsChart({
  data,
  initialRange,
}: {
  data: Extract<DailyTotalsData, { kind: "runs" }>;
  initialRange: TotalsRange;
}) {
  const options = ranges.filter(({ value }) => data.ranges[value]);
  const { range, setRange, active, setActive } = useChartRange(
    chartId,
    options,
    data.ranges[initialRange]
      ? initialRange
      : (options[0]?.value ?? initialRange),
  );
  const current = data.ranges[range];
  const points: Point[] = (current?.points ?? []).map((p) => ({
    day: p.day,
    y: p.runs,
    y2: p.world_records,
  }));
  const shown = active === null ? undefined : points[active];
  const total = points.reduce((sum, point) => sum + point.y, 0);
  const records = points.reduce((sum, point) => sum + point.y2, 0);
  const first = points[0];
  const last = points.at(-1);
  if (!options.length) return null;
  const bucketDays = current?.bucket_days ?? 1;
  const rangeLabel = ranges.find((r) => r.value === range)?.label ?? "";
  const monthStart = data.ranges.month?.points[0]?.day;
  const withinMonth =
    range === "all" && first && monthStart && first.day >= monthStart;

  return (
    <ChartPanel
      id={chartId}
      title="Run history"
      collapsedSummary={
        <>
          <span>
            <strong className="text-accent">{count.format(total)}</strong>{" "}
            {total === 1 ? "run" : "runs"}
          </span>
          <span>
            <strong className="text-gold">{count.format(records)}</strong>{" "}
            {records === 1 ? "world record" : "world records"}
          </span>
        </>
      }
      controls={
        options.length > 1 && (
          <Segmented
            label="Run history range"
            className="[&_button]:px-2"
            options={options}
            value={range}
            onChange={setRange}
          />
        )
      }
    >
      <div className="flex flex-col @xl:flex-row">
        <div className="min-w-0 flex-1 px-3 pt-2 pb-2.5">
          {points.length < 2 || !first || !last ? (
            <p className="text-text-muted py-2 text-xs">
              Not enough history for this range
            </p>
          ) : (
            <>
              <LineChart
                key={range}
                label={`Runs and world records per ${bucketDays === 1 ? "day" : `${bucketDays} days`}, ${rangeLabel.toLowerCase()}. Use the arrow keys to read each point.`}
                points={points.map((p) => ({
                  x: Date.parse(p.day),
                  y: p.y,
                  y2: p.y2,
                }))}
                active={active}
                onActive={setActive}
                formatValue={(value) => axis.format(Math.round(value))}
                smooth
              />
              <div
                aria-hidden
                className="text-text-muted flex justify-between gap-2 pl-10 text-xs tabular-nums"
              >
                <span>{date.format(new Date(first.day))}</span>
                <span>{date.format(bucketEnd(last.day, bucketDays))}</span>
              </div>
            </>
          )}
        </div>
        <div className="border-border flex flex-col gap-2 border-t px-3 py-3 @xl:w-52 @xl:shrink-0 @xl:border-t-0 @xl:border-l">
          <p aria-live="polite" className="flex min-w-0 flex-col gap-1">
            <span className="text-text-muted text-xs tabular-nums">
              {shown ? when(shown.day, bucketDays) : "Range totals"}
            </span>
            <Amount value={shown?.y ?? total} unit="run" swatch="bg-accent" />
            <Amount
              value={shown?.y2 ?? records}
              unit="world record"
              swatch="bg-gold"
            />
          </p>
          {withinMonth && (
            <p className="text-text-muted text-xs">
              All recorded 2.0 runs fall within the last 30 days.
            </p>
          )}
        </div>
      </div>
    </ChartPanel>
  );
}

function Amount({
  value,
  unit,
  swatch,
}: {
  value: number;
  unit: string;
  swatch: string;
}) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span
        aria-hidden
        className={`${swatch} size-2 self-center rounded-full`}
      />
      <span className="text-base font-semibold tabular-nums">
        {count.format(value)}
      </span>{" "}
      <span className="text-text-muted text-xs">
        {value === 1 ? unit : `${unit}s`}
      </span>
    </span>
  );
}

/** The days a point covers: one date, or a span of them. */
function when(start: string, bucketDays: number): string {
  const first = new Date(start);
  if (bucketDays <= 1) return date.format(first);
  const last = bucketEnd(start, bucketDays);
  return `${day.format(first)} – ${date.format(last)}`;
}

function bucketEnd(start: string, days: number) {
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + days - 1);
  return end;
}
