// One ranking on the overview, framed like the home page's panels: its own top three as a podium, then everyone
// after them as rows of rank, player, a bar for how far along they are, and the value. Both rankings share this
// shape, so the two columns line up row for row.
import type { LucideIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import type { Schemas } from "@/api/client";
import { Empty, Panel } from "@/features/home/HomePanel";
import { Avatar } from "@/ui/Avatar";
import { classNames } from "@/ui/classNames";
import { Flag } from "@/ui/Flag";
import { Link } from "@/ui/Link";
import { Podium } from "./Podium";

type Standing = Schemas["Standing"];

export function RankPanel({
  title,
  icon,
  href,
  standings,
  empty,
  share,
  value,
  unit,
  podiumValue = value,
  barClassName = "bg-accent",
  className,
}: {
  title: string;
  icon: LucideIcon;
  /** The full list. */
  href: string;
  standings: Standing[];
  empty: string;
  /** How full the row's bar is, 0 to 1. */
  share: (standing: Standing) => number;
  value: (standing: Standing) => ReactNode;
  /** The caption under the podium's value: "points", "of 51 maps". */
  unit: string;
  /** The podium's big value, when the row's is too wide for it. */
  podiumValue?: (standing: Standing) => ReactNode;
  barClassName?: string;
  className?: string;
}) {
  const top = standings.slice(0, 3);
  const rest = standings.slice(3);
  return (
    <Panel title={title} href={href} icon={icon} className={className}>
      {standings.length === 0 ? (
        <Empty>{empty}</Empty>
      ) : (
        <>
          <Podium standings={top} value={podiumValue} unit={unit} />
          <ol className="flex flex-1 flex-col">
            {rest.map((standing, index) => (
              <li
                key={standing.player.steamid64}
                className="border-border motion-enter flex min-w-0 border-b last:border-0"
                style={
                  {
                    "--motion-delay": `${Math.min(index, 12) * 20 + 60}ms`,
                  } as CSSProperties
                }
              >
                <Link
                  href={`/players/${standing.player.steamid64}`}
                  className="hover:bg-surface-raised/60 group flex h-12 min-w-0 flex-1 items-center gap-3 px-4 transition-colors duration-(--duration-fast)"
                >
                  {/* Plain even when tied into the top three: the podium already carries the medals. */}
                  <span className="text-text-subtle w-6 shrink-0 text-center text-xs font-bold tabular-nums">
                    {standing.rank}
                  </span>
                  <Avatar
                    name={standing.player.name}
                    src={standing.player.avatar_url ?? undefined}
                    size="md"
                  />
                  <span className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span className="group-hover:text-accent truncate text-sm font-semibold transition-colors duration-(--duration-fast)">
                      {standing.player.name}
                    </span>
                    <Flag code={standing.player.country_code} />
                  </span>
                  <span
                    aria-hidden
                    className="bg-surface-raised hidden h-1.5 w-20 shrink-0 overflow-hidden rounded-full @md:block"
                  >
                    <span
                      className={classNames(
                        "block h-full rounded-full",
                        barClassName,
                      )}
                      style={{
                        width: `${Math.max(4, Math.min(1, share(standing)) * 100)}%`,
                      }}
                    />
                  </span>
                  <span className="w-20 shrink-0 text-right text-sm font-bold tabular-nums">
                    {value(standing)}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </>
      )}
    </Panel>
  );
}
