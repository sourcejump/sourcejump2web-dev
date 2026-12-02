// Maps tier choices and their counts share a compact menu with a visible selected row.
import { ChevronDown, Layers3 } from "lucide-react";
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
                  ? "bg-text/8 hover:bg-text/8 focus-visible:bg-text/8 aria-checked:!bg-text/8 aria-checked:hover:!bg-text/8 aria-checked:focus-visible:!bg-text/8 font-semibold"
                  : "hover:bg-surface-overlay hover:text-text focus-visible:bg-surface-overlay focus-visible:text-text",
              )}
            >
              <span className="flex w-14 shrink-0 justify-center">
                {tier == null ? (
                  label
                ) : (
                  <TierBadge
                    tier={tier}
                    tierCount={byTier.length}
                    format="long"
                  />
                )}
              </span>
              <span className="text-text-muted ml-auto w-12 shrink-0 text-center text-xs font-normal tabular-nums">
                {number.format(count)} {count === 1 ? "map" : "maps"}
              </span>
            </MenuLink>
          </div>
        );
      })}
    </Menu>
  );
}
