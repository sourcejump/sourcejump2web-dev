import { Check, ChevronDown, Layers3, RotateCcw } from "lucide-react";
import { Menu, MenuLink, MenuSeparator } from "@/ui/Menu";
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
  const AllIcon = selected == null ? Check : RotateCcw;
  return (
    <Menu
      label={
        selected == null
          ? "Filter by tier: All tiers"
          : `Filter by tier: Tier ${selected}`
      }
      triggerClassName="border-border bg-surface hover:bg-surface-raised flex h-9 items-center justify-between gap-2 rounded-md border px-3 text-sm whitespace-nowrap"
      trigger={
        <>
          {selected == null ? (
            <Layers3 aria-hidden className="text-text-muted size-3.5" />
          ) : (
            <TierBadge tier={selected} tierCount={byTier.length} />
          )}
          {selected == null ? "All tiers" : "Tier"}
          <ChevronDown aria-hidden className="text-text-muted size-4" />
        </>
      }
    >
      <MenuLink
        href={tierHref(null)}
        scroll={false}
        role="menuitemradio"
        aria-checked={selected == null}
      >
        <AllIcon aria-hidden />
        All tiers
        <span className="text-text-muted ml-auto text-xs tabular-nums">
          {total} maps
        </span>
      </MenuLink>
      <MenuSeparator />
      {byTier.map((count, index) => {
        const tier = index + 1;
        if (!count && selected !== tier) return null;
        return (
          <MenuLink
            key={tier}
            href={tierHref(tier)}
            scroll={false}
            role="menuitemradio"
            style={
              selected === tier
                ? {
                    backgroundColor: `color-mix(in oklch, ${tierColor(tier, byTier.length)} 15%, transparent)`,
                    boxShadow: `inset 2px 0 ${tierColor(tier, byTier.length)}`,
                  }
                : undefined
            }
            aria-checked={selected === tier}
            aria-label={`Tier ${tier}, ${count} maps`}
          >
            <TierBadge tier={tier} tierCount={byTier.length} />
            <span className="text-text-muted ml-auto text-xs tabular-nums">
              {count} {count === 1 ? "map" : "maps"}
            </span>
          </MenuLink>
        );
      })}
    </Menu>
  );
}
