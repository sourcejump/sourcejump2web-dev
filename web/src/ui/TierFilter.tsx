// Maps tier choices and their counts share a compact menu with a visible selected row.
import { Check, ChevronDown, Layers3, RotateCcw } from "lucide-react";
import { Menu, MenuLink, MenuSeparator } from "@/ui/Menu";
import { TierBadge } from "@/ui/TierBadge";
import { classNames } from "@/ui/classNames";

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
      compact
      label={`Filter by tier: ${label}`}
      triggerClassName="border-border bg-bg hover:bg-text/1 flex h-9 items-center gap-2 rounded-md border px-3 text-sm whitespace-nowrap transition-colors duration-(--duration-fast)"
      trigger={
        <>
          {selected == null ? (
            <Layers3 aria-hidden className="text-text-muted size-3.5" />
          ) : (
            <TierBadge tier={selected} tierCount={byTier.length} />
          )}
          {label}
          <ChevronDown aria-hidden className="text-text-muted size-4" />
        </>
      }
    >
      {choices.map(({ tier, label, count }, index) => {
        const checked = tier === (selected ?? null);
        return (
          <div key={tier ?? "all"} role="none">
            {index === 1 && <MenuSeparator />}
            <MenuLink
              href={tierHref(tier)}
              scroll={false}
              role="menuitemradio"
              aria-checked={checked}
              className={classNames(
                "gap-2 px-2 whitespace-nowrap",
                checked
                  ? "bg-text/8 hover:bg-text/8 focus-visible:bg-text/8 font-semibold"
                  : "hover:bg-text/6 focus-visible:bg-text/6",
              )}
            >
              <span className="grid min-w-7 shrink-0 place-items-center">
                {tier != null ? (
                  <TierBadge tier={tier} tierCount={byTier.length} />
                ) : checked ? (
                  <Check aria-hidden className="text-accent!" />
                ) : selected != null ? (
                  <RotateCcw aria-hidden className="text-accent!" />
                ) : null}
              </span>
              {label}
              <span className="text-text-muted ml-auto pl-1 text-xs font-normal tabular-nums">
                {number.format(count)} {count === 1 ? "map" : "maps"}
              </span>
            </MenuLink>
          </div>
        );
      })}
    </Menu>
  );
}
