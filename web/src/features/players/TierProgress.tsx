// Completion bars and links to the finished and remaining maps in each populated tier.
import { classNames } from "@/ui/classNames";
import { Link } from "@/ui/Link";
import { TierBadge, tierColor } from "@/ui/TierBadge";

const number = new Intl.NumberFormat("en");

export function TierProgress({
  completed,
  totals,
  styleName,
  href,
}: {
  completed: number[];
  totals: number[];
  styleName: string;
  href: (tier: number, finished: boolean) => string;
}) {
  if (!totals.some((total) => total > 0)) {
    return (
      <p className="text-text-muted text-sm">No tiered maps to show yet.</p>
    );
  }

  const dense = totals.filter((total) => total > 0).length > 8;

  return (
    <div className="max-h-56 min-h-0 flex-1 scrollbar-thin overflow-y-auto @4xl:max-h-none">
      <table className="h-full w-full table-fixed text-sm tabular-nums">
        <thead className="bg-surface text-text-muted sticky top-0 z-1 text-xs">
          <tr>
            <th scope="col" className="w-11 pb-1 text-left font-medium">
              Tier
            </th>
            <th scope="col" className="pb-1 text-left font-medium">
              <span className="sr-only">Completion</span>
            </th>
            <th scope="col" className="w-14 pb-1 text-right font-medium">
              Done
            </th>
            <th scope="col" className="w-14 pb-1 text-right font-medium">
              Left
            </th>
          </tr>
        </thead>
        <tbody className={dense ? "text-xs" : undefined}>
          {totals.map((total, index) => {
            if (!total) return null;
            const tier = index + 1;
            const done = Math.min(completed[index] ?? 0, total);
            const left = total - done;
            return (
              <tr key={tier}>
                <th
                  scope="row"
                  className={classNames(
                    "py-0.5 text-left",
                    dense && "[&>span]:h-4",
                  )}
                >
                  <TierBadge tier={tier} tierCount={totals.length} />
                </th>
                <td>
                  <div
                    aria-hidden
                    className="bg-surface-overlay h-1.5 overflow-hidden rounded-full"
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${(done / total) * 100}%`,
                        backgroundColor: tierColor(tier, totals.length),
                      }}
                    />
                  </div>
                </td>
                <td className="text-right font-semibold">
                  <TierCount
                    count={done}
                    tier={tier}
                    styleName={styleName}
                    href={href(tier, true)}
                    state="finished"
                  />
                </td>
                <td className="text-text-muted text-right">
                  <TierCount
                    count={left}
                    tier={tier}
                    styleName={styleName}
                    href={href(tier, false)}
                    state="remaining"
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function TierCount({
  count,
  tier,
  styleName,
  href,
  state,
}: {
  count: number;
  tier: number;
  styleName: string;
  href: string;
  state: "finished" | "remaining";
}) {
  return count > 0 ? (
    <Link
      href={href}
      aria-label={`${number.format(count)} tier ${tier} ${count === 1 ? "map" : "maps"} ${state} in ${styleName}`}
      className="hover:text-accent-hover rounded-sm underline-offset-4 hover:underline"
    >
      {number.format(count)}
    </Link>
  ) : (
    <span className="text-text-muted">{number.format(count)}</span>
  );
}
