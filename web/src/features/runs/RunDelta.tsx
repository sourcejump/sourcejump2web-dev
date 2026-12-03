import { formatTime } from "./time";

export function RunDelta({
  time,
  record,
  runnerUp,
  compact = false,
}: {
  time: number;
  record?: number | null;
  runnerUp?: number | null;
  compact?: boolean;
}) {
  if (record == null) return null;
  const behind = time > record;
  const reference = behind ? record : time === record ? runnerUp : null;
  if (reference == null) return null;
  const gap = behind ? time - reference : reference - time;
  if (Math.round(gap * 1_000) <= 0) return null;

  return (
    <span
      className={`${behind ? "text-danger" : "text-success"} ${compact ? "text-xs" : "text-sm"} font-medium tabular-nums`}
      data-tooltip={behind ? "Gap to world record" : "Lead over second place"}
    >
      ({behind ? "+" : "−"}
      {formatTime(gap)})
    </span>
  );
}
