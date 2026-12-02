// A few linked options in one pill, the chosen one raised with an accent dot. Sized to match ChoiceMenu. An option
// can be off (shown, not linked) and can carry a small count after its label.
import { classNames } from "./classNames";
import { Link } from "./Link";

export interface SegmentOption {
  href: string;
  label: string;
  current: boolean;
  /** A count or share after the label. */
  detail?: string;
  /** Shown but not linked; `title` says why. */
  disabled?: boolean;
  title?: string;
}

export function Segment({
  label,
  options,
  className,
}: {
  label: string;
  options: SegmentOption[];
  className?: string;
}) {
  const base =
    "flex flex-1 items-center justify-center gap-1.5 rounded-sm px-3 text-sm whitespace-nowrap transition-colors duration-(--duration-fast)";
  return (
    <nav
      aria-label={label}
      className={classNames(
        "border-border bg-surface flex h-9 items-stretch gap-0.5 rounded-md border p-0.5",
        className,
      )}
    >
      {options.map((option) => {
        const content = (
          <>
            {option.current && (
              <span aria-hidden className="bg-accent size-1.5 rounded-full" />
            )}
            {option.label}
            {option.detail && (
              <span className="text-text-subtle text-xs font-normal tabular-nums">
                {option.detail}
              </span>
            )}
          </>
        );
        if (option.disabled) {
          return (
            <span
              key={option.label}
              aria-disabled
              title={option.title}
              className={classNames(
                base,
                "text-text-subtle cursor-not-allowed",
              )}
            >
              {content}
            </span>
          );
        }
        return (
          <Link
            key={option.label}
            href={option.href}
            scroll={false}
            aria-current={option.current ? "page" : undefined}
            className={classNames(
              base,
              option.current
                ? "bg-surface-overlay text-text ring-border-strong font-semibold ring-1 ring-inset"
                : "text-text-muted hover:bg-surface-raised hover:text-text",
            )}
          >
            {content}
          </Link>
        );
      })}
    </nav>
  );
}
