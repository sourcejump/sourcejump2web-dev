// The top of the Maps page: the maps that joined the list last and the week's most played, side by side in the home
// page's panel frame. Both lists are the same length, so the two panels end together.
import { Clock, Sparkles } from "lucide-react";
import type { CSSProperties } from "react";
import { Empty, Panel } from "@/features/home/HomePanel";
import { Link } from "@/ui/Link";
import { TierBadge } from "@/ui/TierBadge";

export interface HighlightMap {
  name: string;
  tier?: number | null;
  detail: string;
}

/** Rows per panel, so the two line up whatever each list holds. */
const ROWS = 5;

export function MapHighlights({
  newest,
  played,
  newestHref,
  playedHref,
  tierCount,
  selected,
}: {
  newest: HighlightMap[];
  played: HighlightMap[];
  newestHref: string;
  playedHref: string;
  tierCount: number | null | undefined;
  selected: number | undefined;
}) {
  const suffix = selected != null ? ` tier ${selected}` : "";
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <HighlightPanel
        title="New maps"
        icon={Sparkles}
        href={newestHref}
        maps={newest}
        empty={`No new${suffix} maps yet.`}
        tierCount={tierCount}
      />
      <HighlightPanel
        title="Played this week"
        icon={Clock}
        href={playedHref}
        maps={played}
        empty={`No${suffix} map was played this week.`}
        tierCount={tierCount}
      />
    </div>
  );
}

function HighlightPanel({
  title,
  icon,
  href,
  maps,
  empty,
  tierCount,
}: {
  title: string;
  icon: typeof Sparkles;
  href: string;
  maps: HighlightMap[];
  empty: string;
  tierCount: number | null | undefined;
}) {
  const shown = maps.slice(0, ROWS);
  return (
    <Panel title={title} href={href} icon={icon}>
      {shown.length === 0 ? (
        <Empty>{empty}</Empty>
      ) : (
        <ol className="flex flex-col">
          {shown.map((map, index) => (
            <li
              key={map.name}
              className="border-border motion-enter border-b last:border-0"
              style={
                {
                  "--motion-delay": `${index * 25}ms`,
                } as CSSProperties
              }
            >
              <Link
                href={`/maps/${map.name}`}
                className="hover:bg-surface-raised/60 group flex h-11 items-center gap-3 px-4 transition-colors duration-(--duration-fast)"
              >
                <span className="text-text-subtle w-4 shrink-0 text-right text-xs font-semibold tabular-nums">
                  {index + 1}
                </span>
                {map.tier != null && tierCount != null ? (
                  <TierBadge tier={map.tier} tierCount={tierCount} />
                ) : (
                  <span className="text-text-subtle inline-flex h-5 min-w-7 items-center justify-center text-xs">
                    –
                  </span>
                )}
                <span className="group-hover:text-accent min-w-0 flex-1 truncate text-sm font-semibold transition-colors duration-(--duration-fast)">
                  {map.name}
                </span>
                <span className="text-text-muted shrink-0 text-xs tabular-nums">
                  {map.detail}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
