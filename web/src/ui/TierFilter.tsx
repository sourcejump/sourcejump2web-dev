import { Check, RotateCcw } from "lucide-react";
import { Link } from "@/ui/Link";
import { TierBadge, tierColor } from "@/ui/TierBadge";

export function TierFilter({
  byTier,
  total,
  selected,
  tierHref,
}: {
  byTier: number[];
  total: number;
  selected: number | undefined;
  tierHref: (tier: number | null) => string;
}) {
  if (!byTier.length || !total) return null;
  const tiers = byTier.map((count, i) => ({
    tier: i + 1,
    count,
    color: tierColor(i + 1, byTier.length),
  }));
  const untiered = total - byTier.reduce((sum, n) => sum + n, 0);
  return (
    <div className="min-w-0 basis-full space-y-1">
      <nav
        aria-label="Filter by tier"
        className="flex gap-1.5 overflow-x-auto py-1"
      >
        {[{ tier: null, count: total, color: undefined }, ...tiers].map(
          ({ tier, count, color }) => {
            const active = (selected ?? null) === tier;
            return (
              <Link
                key={tier ?? "all"}
                scroll={false}
                href={tierHref(active ? null : tier)}
                aria-current={active ? "page" : undefined}
                aria-label={`${tier === null ? (active ? "All tiers" : "Reset to all tiers") : `Tier ${tier}`}, ${count} maps`}
                style={active && color ? { borderColor: color } : undefined}
                className={`flex h-8 flex-auto items-center justify-center gap-1.5 rounded-md border px-2 text-sm whitespace-nowrap ${active ? "border-border-strong bg-surface-overlay" : "border-border bg-surface hover:bg-surface-raised"}`}
              >
                {tier === null ? (
                  <>
                    {active ? (
                      <Check aria-hidden className="text-accent size-3.5" />
                    ) : (
                      <RotateCcw
                        aria-hidden
                        className="text-text-muted size-3.5"
                      />
                    )}{" "}
                    All tiers
                  </>
                ) : (
                  <TierBadge tier={tier} tierCount={byTier.length} />
                )}
                <span className="text-text-muted text-xs tabular-nums">
                  {count.toLocaleString("en")}
                  {tier === null && " maps"}
                </span>
                {tier !== null && active && (
                  <span className="text-xs tabular-nums" style={{ color }}>
                    {Math.round((count / total) * 100)}%
                  </span>
                )}
              </Link>
            );
          },
        )}
        {untiered > 0 && (
          <span className="border-border text-text-muted flex shrink-0 items-center rounded-md border border-dashed px-2 text-xs">
            No tier · {untiered}
          </span>
        )}
      </nav>
      <div
        aria-hidden
        className="bg-surface-raised flex h-1 gap-px overflow-hidden rounded-full"
      >
        {tiers
          .filter((t) => t.count > 0)
          .map((t) => (
            <span
              key={t.tier}
              style={{
                flexGrow: t.count,
                backgroundColor: t.color,
                opacity: selected && selected !== t.tier ? 0.25 : 1,
              }}
            />
          ))}
        {untiered > 0 && <span style={{ flexGrow: untiered }} />}
      </div>
    </div>
  );
}
