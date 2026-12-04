import { Trophy } from "lucide-react";
import type { ReactNode } from "react";
import { formatTime, trackName } from "@/features/runs/time";
import { classNames } from "@/ui/classNames";
import { Link } from "@/ui/Link";

export function ProfileRunCard({
  run,
  styleName,
  record,
  placement,
  finishedAt,
  gap,
}: {
  run: {
    run_id: number;
    map: string;
    style: string;
    track: number;
    time: number;
  };
  styleName: string;
  record?: string;
  placement?: ReactNode;
  finishedAt?: ReactNode;
  gap?: ReactNode;
}) {
  const time = formatTime(run.time);
  return (
    <li className="border-border bg-surface-raised hover:border-border-strong focus-within:border-border-strong relative isolate flex items-center justify-between gap-3 rounded-md border px-3 py-2.5 transition-colors duration-(--duration-fast)">
      <Link
        href={`/runs/${run.run_id}`}
        aria-label={`View ${record ? "world record" : "run"} on ${run.map}: ${time}`}
        className="peer/run absolute inset-0 rounded-md"
      />
      <div className="pointer-events-none relative min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          {placement}
          <Link
            href={`/maps/${run.map}?style=${encodeURIComponent(run.style)}${run.track ? `&track=${run.track}` : ""}`}
            className="hover:text-accent pointer-events-auto block min-w-0 truncate text-sm font-semibold"
          >
            {run.map}
          </Link>
        </div>
        <div className="text-text-muted flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <span>
            {styleName} · {trackName(run.track)}
          </span>
          {finishedAt}
        </div>
      </div>
      <div className="pointer-events-none relative grid shrink-0 justify-items-end gap-1 peer-hover/run:[&_.run-time]:underline peer-focus-visible/run:[&_.run-time]:underline">
        <span
          className={classNames(
            "flex items-center gap-1.5 text-sm font-semibold tabular-nums",
            record && "text-gold",
          )}
        >
          {record && (
            <Trophy role="img" aria-label={record} className="size-3.5" />
          )}
          <span className="run-time">{time}</span>
        </span>
        {gap}
      </div>
    </li>
  );
}
