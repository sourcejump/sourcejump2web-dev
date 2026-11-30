// Explain the formula served with this board. Old API responses still use the time-ratio formula.
import { ChevronDown, Info } from "lucide-react";
import type { Schemas } from "@/api/client";
import { PointsDetails } from "./PointsDetails";
import { readRecordFormula } from "./points";

const numbers = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

export function PointsNote({
  formula,
  legacy,
}: {
  formula: Schemas["PointsFormula"];
  legacy: boolean;
}) {
  const recordFormula = readRecordFormula(formula);

  return (
    <details className="group border-border @container border-t px-4 py-3">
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
      <div className="mt-4 flex min-w-0 flex-col gap-5">
        <div className="grid min-w-0 gap-5 @2xl:grid-cols-2 @2xl:items-center">
          <div className="text-text-muted flex flex-col gap-2 text-sm leading-relaxed">
            {formula.draft && (
              <p>The community is still testing this scoring formula.</p>
            )}
            {recordFormula ? (
              <>
                <p>
                  <strong className="text-text">Completion points</strong> start
                  at {numbers.format(recordFormula.finish_base)} for tier 1.
                  Each tier multiplies that amount by{" "}
                  {numbers.format(recordFormula.finish_growth_percent / 100)}.
                </p>
                <p>
                  <strong className="text-text">Speed points</strong> come from
                  a pool that grows with the map&apos;s tier and the number of
                  finishers. The record gets the full pool. Your share depends
                  on how far your time is from the record compared with the
                  median finisher&apos;s time.
                </p>
                <p>
                  Bonuses use their own tier and award{" "}
                  {recordFormula.bonus_percent}% of the calculated points.
                </p>
              </>
            ) : (
              <TimeRatioNotes formula={formula} />
            )}
            <p>
              {legacy
                ? "Pre-2.0 records use the original map tiers and count on their own board."
                : "Each style has its own standings, with separate rankings for main maps and bonuses."}
            </p>
            {!legacy && !formula.tiers && (
              <p>Tracks start awarding points when tiers are published.</p>
            )}
          </div>
          {recordFormula && (
            <ShareChart sharePercent={recordFormula.median_share_percent} />
          )}
        </div>
        {recordFormula && <PointsDetails formula={recordFormula} />}
      </div>
    </details>
  );
}

function TimeRatioNotes({ formula }: { formula: object }) {
  const fields = formula as Record<string, unknown>;
  const {
    base,
    growth_percent: growth,
    finish_percent: finish,
    speed_exponent: exponent,
    bonus_percent: bonus,
  } = fields;
  const finite = (value: unknown): value is number =>
    typeof value === "number" && Number.isFinite(value);

  if (!finite(base) || !finite(finish)) {
    return <p>The full scoring breakdown is unavailable for this board.</p>;
  }

  return (
    <>
      <p>
        A tier 1 world record is worth {numbers.format(base)} points.
        {finite(growth) &&
          ` Each tier multiplies the value by ${numbers.format(growth / 100)}.`}
      </p>
      <p>
        Finishing earns {numbers.format(finish)}% of a map&apos;s value. Faster
        times earn a share of the remainder, and the world record gets it all.
        {finite(exponent) && (
          <>
            {" "}
            The speed share is (record time ÷ your time)<sup>{exponent}</sup>.
          </>
        )}
      </p>
      {finite(bonus) && (
        <p>
          A bonus earns {numbers.format(bonus)}% of the calculation at its own
          tier.
        </p>
      )}
    </>
  );
}

function ShareChart({ sharePercent }: { sharePercent: number }) {
  const share = sharePercent / 100;
  const width = 300;
  const height = 90;
  const curve = Array.from({ length: 31 }, (_, i) => {
    const distance = i / 10;
    return `${i === 0 ? "M" : "L"}${distance * 100},${(1 - share ** distance) * height}`;
  }).join(" ");
  return (
    <figure className="min-w-0 space-y-2">
      <figcaption className="text-text-muted text-xs">
        Share of the world record&apos;s speed points
      </figcaption>
      <div className="border-border-strong relative h-24 border-b border-l">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full"
          aria-hidden
        >
          <path
            d={`${curve} L${width},${height} L0,${height} Z`}
            className="fill-accent-soft"
          />
          <path
            d={curve}
            fill="none"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
            className="stroke-accent"
          />
        </svg>
      </div>
      <dl className="text-text-muted grid grid-cols-3 gap-2 text-xs">
        <div>
          <dt>World record</dt>
          <dd className="text-text font-semibold">100%</dd>
        </div>
        <div>
          <dt>Adjusted median gap</dt>
          <dd className="text-text font-semibold">
            {numbers.format(sharePercent)}%
          </dd>
        </div>
        <div>
          <dt>Twice that gap</dt>
          <dd className="text-text font-semibold">
            {numbers.format(share ** 2 * 100)}%
          </dd>
        </div>
      </dl>
    </figure>
  );
}
