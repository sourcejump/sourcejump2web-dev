// Maps tier choices and their counts share a compact menu with a visible selected row.
import { Check, ChevronDown, Layers3 } from "lucide-react";
import { Menu, MenuLink } from "@/ui/Menu";
import { TierBadge } from "@/ui/TierBadge";

const number = new Intl.NumberFormat("en");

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
  const label = selected == null ? "All tiers" : `Tier ${selected}`;
  const choices = [
    { tier: null, label: "All tiers", count: total },
    ...byTier.flatMap((count, index) => {
      const tier = index + 1;
      return count || selected === tier
        ? [{ tier, label: `Tier ${tier}`, count }]
        : [];
    }),
  ];

  return (
    <Menu
      label={`Filter by tier: ${label}`}
      triggerClassName="border-border flex h-9 items-center gap-2 rounded-md border px-3 text-sm whitespace-nowrap"
      trigger={
        <>
          {selected == null ? (
            <>
              <Layers3 aria-hidden className="text-text-muted size-3.5" />
              {label}
            </>
          ) : (
            <TierBadge
              tier={selected}
              tierCount={byTier.length}
              format="long"
            />
          )}
          <ChevronDown aria-hidden className="text-text-muted size-4" />
        </>
      }
    >
      {choices.map(({ tier, label, count }) => {
        const checked = tier === (selected ?? null);
        return (
          <MenuLink
            key={tier ?? "all"}
            href={tierHref(tier)}
            scroll={false}
            role="menuitemradio"
            aria-checked={checked}
            className="whitespace-nowrap"
          >
            <Check
              aria-hidden
              className={checked ? "shrink-0" : "invisible shrink-0"}
            />
            {tier === null ? (
              <span>{label}</span>
            ) : (
              <TierBadge tier={tier} tierCount={byTier.length} format="long" />
            )}
            <span className="text-text-muted ml-auto pl-3 text-right text-xs font-normal tabular-nums">
              {number.format(count)} {count === 1 ? "map" : "maps"}
            </span>
          </MenuLink>
        );
      })}
    </Menu>
  );
}
