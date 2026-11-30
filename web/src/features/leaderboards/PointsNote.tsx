// How points are counted, in plain words, from the formula the API sends. The live API has moved from the typed
// shape (`base`, `growth_percent`, `finish_percent`) to a newer one (`finish_base`, `finish_growth_percent`, ...),
// so the note reads either, and leaves out any sentence whose numbers are missing rather than printing NaN.
import { ChevronDown, Info } from "lucide-react";
import type { Schemas } from "@/api/client";

const numbers = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

export function PointsNote({
  formula,
  legacy,
}: {
  formula: Schemas["PointsFormula"];
  /** The pre-2.0 view, counted on the old site's tiers. */
  legacy: boolean;
}) {
  const fields = formula as unknown as Record<string, unknown>;
  const read = (...keys: string[]) => {
    for (const key of keys) {
      const value = fields[key];
      if (typeof value === "number" && Number.isFinite(value)) return value;
    }
    return undefined;
  };
  const base = read("finish_base", "base");
  const growth = read("finish_growth_percent", "growth_percent");
  const finishPercent = read("finish_percent");
  const bonusPercent = read("bonus_percent");
  const recordPoints = read("record_tier_points");

  const sentences: string[] = [];
  if (base !== undefined) {
    const perTier =
      growth === undefined
        ? ""
        : growth === 200
          ? ", and that doubles with each tier up"
          : `, and that grows ${numbers.format(growth / 100)}× with each tier up`;
    sentences.push(
      `Finishing a tier 1 map is worth ${numbers.format(base)} points${perTier}.`,
    );
  }
  if (finishPercent !== undefined) {
    sentences.push(
      `Finishing earns ${finishPercent}% of a map's value; the rest is for speed, all of it at the world record.`,
    );
  } else if (recordPoints !== undefined) {
    sentences.push(
      "Faster times earn more on top, and the most goes to the world record.",
    );
  }
  if (bonusPercent !== undefined) {
    sentences.push(
      `A bonus is worth ${bonusPercent}% of a map at its own tier.`,
    );
  }
  sentences.push(
    legacy
      ? "Pre-2.0 records are counted on the old site's tiers and never count toward 2.0."
      : "Each style counts on its own, and pre-2.0 runs don't count.",
  );

  return (
    <details className="group border-border border-t px-4 py-3">
      <summary className="text-text-muted hover:text-text flex cursor-pointer list-none items-center gap-2 text-sm font-medium">
        <Info aria-hidden className="size-4" />
        How points work
        {formula.draft && (
          <span className="bg-warning-soft text-warning text-2xs rounded-full px-2 py-0.5 font-semibold">
            Draft formula
          </span>
        )}
        <ChevronDown
          aria-hidden
          className="ml-auto size-4 group-open:rotate-180"
        />
      </summary>
      <p className="text-text-muted mt-3 max-w-4xl text-sm leading-relaxed text-pretty">
        {formula.draft &&
          "Points are a draft until the community agrees on a formula. "}
        {sentences.join(" ")}
        {!legacy && !formula.tiers && " Points start once maps have tiers."}
      </p>
    </details>
  );
}
