// Tier counts stay in the menu so the catalog has space for the maps themselves.
import { ChoiceMenu } from "./ChoiceMenu";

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
  if (!byTier.length) return null;
  return (
    <ChoiceMenu
      label="Tier"
      value={String(selected ?? "all")}
      options={[
        {
          value: "all",
          label: "All",
          detail: total.toLocaleString("en"),
          href: tierHref(null),
        },
        ...byTier.map((count, index) => ({
          value: String(index + 1),
          label: `T${index + 1}`,
          detail: count.toLocaleString("en"),
          quiet: count === 0,
          href: tierHref(index + 1),
        })),
      ]}
    />
  );
}
