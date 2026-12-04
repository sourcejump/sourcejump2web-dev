"use client";
// Personal-best totals also act as shortcuts to the player's populated styles.
import { classNames } from "@/ui/classNames";

const number = new Intl.NumberFormat("en");

export function StyleOverview({
  styles,
  selected,
  onSelect,
}: {
  styles: { key: string; name: string; count: number }[];
  selected: string | undefined;
  onSelect: (key: string) => void;
}) {
  const shown = styles.filter(
    (style) => style.count > 0 || style.key === selected,
  );
  if (!shown.length) return null;
  return (
    <div className="border-border mt-auto flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-t pt-2">
      <span className="text-text-muted text-xs">PBs by style</span>
      <ul
        aria-label="Personal bests by style"
        className="flex flex-wrap gap-1.5"
      >
        {shown.map(({ key, name, count }) => (
          <li key={key}>
            <button
              type="button"
              aria-label={`${name}, ${number.format(count)} ${count === 1 ? "personal best" : "personal bests"}`}
              aria-pressed={selected === key}
              onClick={() => onSelect(key)}
              className={classNames(
                "hover:border-border-strong hover:text-text flex min-h-7 items-center gap-1.5 rounded-md border px-2 text-xs transition-colors",
                key === selected
                  ? "border-accent/30 bg-accent-soft text-accent-hover"
                  : "border-border bg-surface-raised text-text-muted",
              )}
            >
              {name} <span className="font-mono">{number.format(count)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
