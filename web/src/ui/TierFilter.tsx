// The Maps page's tier filter: a chip per tier with its map count, each in its tier's color, over a thin bar showing
// how the list splits by tier. Choosing the chosen tier again clears it.
import type { CSSProperties } from "react";
import { classNames } from "@/ui/classNames";
import { Link } from "@/ui/Link";
import { TierBadge, tierColor } from "@/ui/TierBadge";

const number = new Intl.NumberFormat("en");

const chip =
  "flex h-9 shrink-0 items-center gap-2 rounded-md border px-2.5 text-sm transition-colors duration-(--duration-fast)";

export function TierFilter({
  byTier,
  untiered,
  selected,
  tierHref,
}: {
  /** Maps per tier, tier 1 first; its length is the tier count. */
  byTier: number[];
  untiered: number;
  selected: number | undefined;
  /** Where a tier leads; null for the whole list. */
  tierHref: (tier: number | null) => string;
}) {
  const tierCount = byTier.length;
  const tiered = byTier.reduce((sum, count) => sum + count, 0);
  const total = tiered + untiered;
  if (tierCount === 0 || total === 0) return null;
  const dimmed = (tier: number) => selected != null && selected !== tier;

  return (
    <div className="flex flex-col gap-3">
      <nav
        aria-label="Filter by tier"
        className="-mx-1 flex [scrollbar-width:none] gap-1.5 overflow-x-auto px-1 pb-0.5"
      >
        <Link
          href={tierHref(null)}
          scroll={false}
          aria-current={selected == null ? "page" : undefined}
          className={classNames(
            chip,
            "font-semibold",
            selected == null
              ? "bg-surface-overlay border-border-strong text-text"
              : "border-border text-text-muted hover:bg-surface-raised hover:text-text",
          )}
        >
          All tiers
          <span className="text-text-subtle text-xs font-normal tabular-nums">
            {number.format(tiered)}
          </span>
        </Link>
        {byTier.map((count, index) => {
          const tier = index + 1;
          const color = tierColor(tier, tierCount);
          const current = selected === tier;
          return (
            <Link
              key={tier}
              href={tierHref(current ? null : tier)}
              scroll={false}
              aria-current={current ? "page" : undefined}
              aria-label={`Tier ${tier}, ${number.format(count)} maps`}
              style={
                current
                  ? ({
                      borderColor: `color-mix(in oklch, ${color} 55%, transparent)`,
                      backgroundColor: `color-mix(in oklch, ${color} 10%, transparent)`,
                    } as CSSProperties)
                  : undefined
              }
              className={classNames(
                chip,
                !current && "border-border hover:bg-surface-raised",
                dimmed(tier) && "opacity-60 hover:opacity-100",
                count === 0 && !current && "opacity-40",
              )}
            >
              <TierBadge tier={tier} tierCount={tierCount} />
              <span
                className={classNames(
                  "text-xs tabular-nums",
                  current ? "text-text font-semibold" : "text-text-muted",
                )}
              >
                {number.format(count)}
              </span>
            </Link>
          );
        })}
        {untiered > 0 && (
          <span
            className={classNames(
              chip,
              "border-border text-text-subtle border-dashed",
            )}
          >
            No tier
            <span className="text-xs tabular-nums">
              {number.format(untiered)}
            </span>
          </span>
        )}
      </nav>

      {/* The split at a glance; the chips above are the way to choose. */}
      <div
        aria-hidden
        className="bg-surface-raised flex h-1.5 gap-0.5 overflow-hidden rounded-full"
      >
        {byTier.map((count, index) =>
          count > 0 ? (
            <span
              key={index}
              className={classNames(
                "h-full transition-opacity duration-(--duration-base)",
                dimmed(index + 1) && "opacity-25",
              )}
              style={{
                flexGrow: count,
                backgroundColor: tierColor(index + 1, tierCount),
              }}
            />
          ) : null,
        )}
        {untiered > 0 && (
          <span
            className="bg-border-strong h-full"
            style={{ flexGrow: untiered }}
          />
        )}
      </div>
    </div>
  );
}
