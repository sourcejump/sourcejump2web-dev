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
    <div className="min-w-0 basis-full space-y-2">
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
                aria-label={`${tier === null ? "All tiers" : `Tier ${tier}`}, ${count} maps`}
                style={active && color ? { borderColor: color } : undefined}
                className={`flex h-8 shrink-0 items-center gap-2 rounded-md border px-2.5 text-sm ${active ? "border-border-strong bg-surface-overlay" : "border-border bg-surface hover:bg-surface-raised"}`}
              >
                {tier === null ? (
                  "All tiers"
                ) : (
                  <TierBadge tier={tier} tierCount={byTier.length} />
                )}
                <span className="text-text-muted text-xs tabular-nums">
                  {count.toLocaleString("en")}
                </span>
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
