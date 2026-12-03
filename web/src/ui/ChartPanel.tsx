"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import type { ReactNode } from "react";
import { classNames } from "./classNames";
import { useChartPreference } from "./useChartPreference";

export function ChartPanel({
  id,
  title,
  controls,
  summary,
  collapsedSummary,
  children,
}: {
  id: string;
  title: string;
  controls?: ReactNode;
  summary?: ReactNode;
  collapsedSummary?: ReactNode;
  children: ReactNode;
}) {
  const [preference, setPreference] = useChartPreference(id);
  const collapsed = preference === "collapsed";
  const contents = `${id}-contents`;
  const toggleLabel = `${collapsed ? "Expand" : "Collapse"} ${title.toLowerCase()}`;
  const subtitle = collapsed ? (collapsedSummary ?? summary) : summary;

  return (
    <section
      aria-labelledby={id}
      className="border-border bg-surface @container overflow-hidden rounded-xl border"
    >
      <header
        className={classNames(
          "relative isolate flex min-h-10 flex-wrap items-center gap-x-3 gap-y-2 py-2 pr-12 pl-3",
          !collapsed && "border-border border-b",
        )}
      >
        <div
          className={classNames(
            "pointer-events-none relative flex grow flex-wrap items-baseline gap-x-2 gap-y-0.5",
            collapsed ? "min-w-0" : "min-w-fit",
          )}
        >
          <h2 id={id} className="text-sm font-semibold">
            {title}
          </h2>
          {subtitle && (
            <span className="text-text-muted inline-flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-xs tabular-nums [&_strong]:font-semibold [&>span]:whitespace-nowrap">
              {subtitle}
            </span>
          )}
        </div>
        {!collapsed && controls && (
          <div className="relative max-w-full">{controls}</div>
        )}
        <button
          type="button"
          aria-controls={contents}
          aria-expanded={!collapsed}
          aria-label={toggleLabel}
          data-tooltip={toggleLabel}
          onClick={() => setPreference(collapsed ? null : "collapsed")}
          className="group/chart-toggle hover:bg-text/2 absolute inset-0 -z-10 flex cursor-pointer items-center justify-end pr-3 transition-colors duration-(--duration-fast) focus-visible:outline-none"
        >
          <span className="border-border bg-bg text-text-subtle group-hover/chart-toggle:border-border-strong group-hover/chart-toggle:bg-surface group-hover/chart-toggle:text-text group-focus-visible/chart-toggle:ring-accent grid size-6 place-items-center rounded-md border shadow-sm transition-colors duration-(--duration-fast) group-focus-visible/chart-toggle:ring-2">
            {collapsed ? (
              <ChevronDown aria-hidden className="size-3.5" />
            ) : (
              <ChevronUp aria-hidden className="size-3.5" />
            )}
          </span>
        </button>
      </header>
      <div id={contents} hidden={collapsed}>
        {children}
      </div>
    </section>
  );
}
