// A single map previews each highlight list; expanding it keeps all ranked entries available.
import { ChevronDown, History, TrendingUp } from "lucide-react";
import { Link } from "@/ui/Link";
import { TierBadge } from "@/ui/TierBadge";

interface HighlightMap {
  name: string;
  tier?: number | null;
  detail: string;
}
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
  return (
    <div className="contents">
      {[
        {
          title: "Newest maps",
          icon: History,
          maps: newest,
          href: newestHref,
          more: "Browse newest maps",
        },
        {
          title: "Played this week",
          icon: TrendingUp,
          maps: played,
          href: playedHref,
          more: "Browse recently played maps",
        },
      ].map(({ title, icon: Icon, maps, href, more }) => (
        <details
          key={title}
          className="group border-border bg-surface relative max-w-full min-w-0 rounded-md border"
        >
          <summary className="hover:bg-surface-hover flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-md px-2 text-sm transition-colors duration-(--duration-fast) [&::-webkit-details-marker]:hidden">
            <Icon aria-hidden className="text-accent size-4 shrink-0" />
            <span className="shrink-0 font-semibold">{title}</span>
            <span className="border-border text-text-muted max-w-28 min-w-0 truncate border-l pl-2 text-xs">
              {maps[0]?.name ?? "No maps"}
            </span>
            <ChevronDown
              aria-hidden
              className="text-text-muted size-3.5 shrink-0 group-open:rotate-180"
            />
          </summary>
          <div className="border-border bg-surface-raised shadow-popover absolute top-full left-0 z-20 mt-1 w-64 rounded-xl border px-3 pt-1 pb-2">
            <ol>
              {maps.slice(0, 5).map((map, i) => (
                <li key={map.name}>
                  <Link
                    href={`/maps/${map.name}`}
                    className="text-text-muted hover:bg-surface-overlay hover:text-text flex items-center gap-2 rounded-sm px-1 py-1.5 text-sm"
                  >
                    <span className="text-text-subtle w-3 text-xs">
                      {i + 1}
                    </span>
                    {map.tier != null && tierCount != null && (
                      <TierBadge tier={map.tier} tierCount={tierCount} />
                    )}
                    <span className="min-w-0 flex-1 truncate">{map.name}</span>
                    <span className="text-text-muted text-xs">
                      {map.detail}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
            {!maps.length && (
              <p className="text-text-muted py-2 text-sm">
                No maps{selected ? ` in tier ${selected}` : ""} here yet.
              </p>
            )}
            <Link
              href={href}
              className="text-accent inline-block py-1 text-xs font-medium"
            >
              {more}
            </Link>
          </div>
        </details>
      ))}
    </div>
  );
}
