// A viewer's standing on a badge in one short line: when they earned it, their count towards it, or "Not yet".
import { Check } from "lucide-react";
import type { Schemas } from "@/api/client";
import { formatDate } from "@/features/runs/time";
import { ProgressBar } from "@/ui/ProgressBar";
import { classNames } from "@/ui/classNames";

export function StandingLine({
  standing,
  barClassName = "w-16",
}: {
  standing: Schemas["BadgeStanding"];
  barClassName?: string;
}) {
  if (standing.earned_at) {
    return (
      <span className="text-success flex items-center gap-1 text-xs">
        <Check className="size-3.5" aria-hidden />
        Earned {formatDate(standing.earned_at)}
      </span>
    );
  }
  // A count of one (a single map) says no more than "Not yet".
  if (standing.total > 1) {
    return (
      <span className="text-text-subtle flex items-center gap-2 text-xs tabular-nums">
        <ProgressBar
          done={standing.done}
          total={standing.total}
          label="Your progress"
          className={classNames("shrink-0", barClassName)}
        />
        {standing.done} / {standing.total}
      </span>
    );
  }
  return <span className="text-text-subtle text-xs">Not yet</span>;
}
