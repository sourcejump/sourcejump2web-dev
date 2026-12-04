"use client";

import {
  type KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { formatDate } from "@/features/runs/time";
import { Card } from "@/ui/Card";
import { classNames } from "@/ui/classNames";
import { DayRunsDialog } from "./DayRunsDialog";

const DAY_MS = 86_400_000;
const number = new Intl.NumberFormat("en");
const month = new Intl.DateTimeFormat("en", {
  month: "short",
  timeZone: "UTC",
});
const shades = [
  "bg-border",
  "bg-accent/25",
  "bg-accent/50",
  "bg-accent/75",
  "bg-accent",
];
const cellStyle = { borderRadius: 2 };
const weekdayLabels = ["Mon", "", "Wed", "", "Fri", "", ""];

function summarize(days: number[], today: string) {
  const first = Date.parse(`${today}T00:00:00Z`) - (days.length - 1) * DAY_MS;
  const lead = (new Date(first).getUTCDay() + 6) % 7;
  let total = 0;
  let activeDays = 0;
  let streak = 0;
  let longest = 0;
  const months: { index: number; week: number; name: string }[] = [];
  const dates = days.map((count, index) => {
    total += count;
    if (count > 0) activeDays += 1;
    streak = count > 0 ? streak + 1 : 0;
    longest = Math.max(longest, streak);

    const date = new Date(first + index * DAY_MS);
    if (date.getUTCDate() === 1) {
      months.push({
        index,
        week: Math.floor((lead + index) / 7),
        name: month.format(date),
      });
    }
    const shade = count >= 11 ? 4 : count >= 6 ? 3 : count >= 3 ? 2 : count;
    const label = `${formatDate(date.toISOString())}: ${number.format(count)} ${count === 1 ? "run" : "runs"}`;
    return { day: date.toISOString().slice(0, 10), count, shade, label };
  });
  return {
    dates,
    lead,
    months,
    total,
    activeDays,
    longest,
    weeks: Math.ceil((lead + days.length) / 7),
  };
}

export function PlayerActivity({
  player,
  days,
  today,
  styleNames,
}: {
  player: string;
  days: number[];
  today: string;
  styleNames: Record<string, string>;
}) {
  const { dates, lead, months, total, activeDays, longest, weeks } = useMemo(
    () => summarize(days, today),
    [days, today],
  );
  const [selected, setSelected] = useState<number>();
  const [hovered, setHovered] = useState<number>();
  const [openDay, setOpenDay] = useState<number>();
  const [pointerOpenedDay, setPointerOpenedDay] = useState<number>();
  const scroller = useRef<HTMLDivElement>(null);
  const shown = hovered ?? selected;
  const latest = dates.findLastIndex(({ count }) => count > 0);
  const tabStop = selected ?? (latest === -1 ? dates.length - 1 : latest);
  const columns = { gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` };

  useEffect(() => {
    const container = scroller.current;
    if (container) container.scrollLeft = container.scrollWidth;
  }, [today]);

  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const target = {
      ArrowUp: index - 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 7,
      ArrowRight: index + 7,
      Home: 0,
      End: days.length - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    event.currentTarget.parentElement
      ?.querySelectorAll("button")
      [Math.min(Math.max(target, 0), days.length - 1)]?.focus();
  }

  return (
    <Card
      role="region"
      aria-labelledby="profile-activity"
      padding="compact"
      className="flex min-w-0 flex-col gap-3 rounded-xl"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="profile-activity" className="font-display text-lg font-bold">
          Run activity
        </h2>
        <span className="text-text-muted text-sm">Past year</span>
      </header>

      <dl className="grid grid-cols-3 gap-2">
        {[
          { label: "Total runs", value: total },
          { label: "Active days", value: activeDays },
          {
            label: "Best streak",
            value: longest,
            unit: longest === 1 ? "day" : "days",
          },
        ].map(({ label, value, unit }) => (
          <div key={label} className="flex min-w-0 flex-col">
            <dt className="text-text-muted text-xs">{label}</dt>
            <dd className="text-xl font-bold tabular-nums">
              {number.format(value)}
              {unit && (
                <span className="text-text-muted ml-1 text-xs font-medium">
                  {unit}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>

      {dates.length > 0 && (
        <>
          <div
            ref={scroller}
            className="flex min-w-0 scrollbar-thin overflow-x-auto"
          >
            <div
              aria-hidden
              className="bg-surface text-text-muted text-2xs sticky left-0 z-2 grid shrink-0 grid-rows-7 gap-0.5 pt-5 pr-2 pb-1 leading-none"
            >
              {weekdayLabels.map((label, index) => (
                <span key={index} className="flex items-center">
                  {label}
                </span>
              ))}
            </div>
            <div
              className="flex flex-1 flex-col gap-1 pb-1"
              style={{ minWidth: weeks * 9 - 2 }}
            >
              <div
                aria-hidden
                className="text-text-muted text-2xs grid h-4 grid-rows-1 gap-0.5 overflow-hidden"
                style={columns}
              >
                {months.map(({ index, name, week }) => (
                  <span
                    key={index}
                    className={classNames(week + 3 > weeks && "text-right")}
                    style={{
                      gridColumn: `${Math.max(1, Math.min(week + 1, weeks - 2))} / span ${Math.min(weeks, 3)}`,
                    }}
                  >
                    {name}
                  </span>
                ))}
              </div>
              <div
                role="group"
                aria-label="Daily runs, one square per day. Use the arrow keys to browse."
                className="grid grid-flow-col grid-rows-7 gap-0.5"
                style={columns}
                onPointerLeave={() => setHovered(undefined)}
              >
                {Array.from({ length: lead }, (_, index) => (
                  <span key={index} aria-hidden />
                ))}
                {dates.map(({ shade, label }, index) => (
                  <button
                    key={label}
                    type="button"
                    aria-label={label}
                    data-tooltip={label}
                    style={cellStyle}
                    aria-haspopup="dialog"
                    tabIndex={index === tabStop ? 0 : -1}
                    onFocus={() => setSelected(index)}
                    onBlur={() => {
                      if (openDay === undefined) setPointerOpenedDay(undefined);
                    }}
                    onClick={(event) => {
                      setPointerOpenedDay(event.detail > 0 ? index : undefined);
                      setHovered(undefined);
                      setOpenDay(index);
                    }}
                    onPointerEnter={(event) => {
                      if (event.pointerType === "mouse") setHovered(index);
                    }}
                    onKeyDown={(event) => {
                      setPointerOpenedDay(undefined);
                      move(event, index);
                    }}
                    className={classNames(
                      "aspect-square appearance-none focus-visible:outline-hidden",
                      shades[shade],
                      pointerOpenedDay !== index &&
                        "focus-visible:ring-accent-hover focus-visible:ring-2",
                      hovered === index &&
                        "ring-accent-hover ring-1 ring-inset",
                    )}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
            <p
              aria-live="polite"
              className="text-text-muted min-h-4 tabular-nums"
            >
              {shown === undefined
                ? total > 0
                  ? "Select a day to view its runs"
                  : "No runs in the past year"
                : dates[shown]?.label}
            </p>
            <div
              aria-hidden
              className="text-text-muted ml-auto flex items-center gap-1.5"
            >
              Less
              {shades.map((shade) => (
                <span
                  key={shade}
                  className={`size-2.5 ${shade}`}
                  style={cellStyle}
                />
              ))}
              More
            </div>
          </div>
        </>
      )}
      <DayRunsDialog
        player={player}
        selection={openDay === undefined ? undefined : dates[openDay]}
        hover={hovered === undefined ? undefined : dates[hovered]}
        styleNames={styleNames}
        onClose={() => setOpenDay(undefined)}
      />
    </Card>
  );
}
