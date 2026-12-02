// Maps tier choices and their counts share a compact menu with a visible selected row.
import { Check, ChevronDown, Layers3 } from "lucide-react";
import { Menu, MenuLink, MenuSeparator } from "@/ui/Menu";
import { tierColor } from "@/ui/TierBadge";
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
            <span
              aria-hidden
              className="size-2 rounded-full"
              style={{ backgroundColor: tierColor(selected, byTier.length) }}
            />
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
                  ? "bg-accent-soft hover:bg-accent-soft focus-visible:bg-accent-soft focus-visible:inset-ring-text-subtle font-semibold focus-visible:inset-ring"
                  : "hover:bg-text/6 focus-visible:bg-text/6",
              )}
            >
              <span className="grid size-4 shrink-0 place-items-center">
                {checked ? (
                  <Check aria-hidden className="text-accent!" />
                ) : tier != null ? (
                  <span
                    aria-hidden
                    className="size-2 rounded-full"
                    style={{ backgroundColor: tierColor(tier, byTier.length) }}
                  />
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
