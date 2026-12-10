// A thin bar for how far along something is (a badge's maps done), filling to its value as it appears.
import type { CSSProperties } from "react";
import { classNames } from "./classNames";

export function ProgressBar({
  done,
  total,
  label,
  className,
}: {
  done: number;
  total: number;
  /** Names the bar for screen readers. */
  label: string;
  className?: string;
}) {
  const share = total > 0 ? Math.min(done / total, 1) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      className={classNames(
        "bg-surface-overlay h-1.5 overflow-hidden rounded-full",
        className,
      )}
    >
      <div
        className="bg-accent motion-fill h-full rounded-full"
        style={{ "--fill": share } as CSSProperties}
      />
    </div>
  );
}
