// The newest maps as cards: the map's art with its tier and the name, both linking to the map, then the world
// record, whose time opens the run's stats and whose holder links to their profile.
import { Map as MapIcon, Trophy } from "lucide-react";
import { RunLink } from "@/features/runs/RunLink";
import { formatTime } from "@/features/runs/time";
import { Avatar } from "@/ui/Avatar";
import { Link } from "@/ui/Link";
import { TierBadge } from "@/ui/TierBadge";
import type { HomeData } from "./homeData";
import { AllLink, PanelTitle } from "./HomePanel";

type NewMap = NonNullable<HomeData["maps"]>["maps"][number];

export function HomeMaps({ maps }: { maps: NonNullable<HomeData["maps"]> }) {
  return (
    <section aria-label="New maps" className="flex flex-col gap-3">
      <div className="flex h-6 items-center justify-between">
        <PanelTitle title="New maps" icon={MapIcon} />
        <AllLink href="/maps?sort=newest" />
      </div>
      <ul className="grid grid-cols-2 gap-4 @4xl:grid-cols-4">
        {maps.maps.map((map) => (
          <li key={map.name} className="flex">
            <MapCard map={map} tierCount={maps.tier_count} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function MapCard({
  map,
  tierCount,
}: {
  map: NewMap;
  tierCount?: number | null;
}) {
  const href = `/maps/${map.name}`;
  const record = map.world_record;
  return (
    <div className="border-border bg-surface hover:border-border-strong group flex flex-1 flex-col overflow-hidden rounded-xl border transition-colors duration-(--duration-fast)">
      <Link
        href={href}
        tabIndex={-1}
        aria-hidden
        className="bg-surface-raised relative block aspect-video overflow-hidden"
      >
        {map.image && (
          // Map images are pre-sized by the file host.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={map.image.thumbnail_url}
            alt=""
            loading="lazy"
            style={{ objectPosition: `50% ${map.image.focus}%` }}
            className="size-full object-cover transition-transform duration-(--duration-slow) ease-(--ease-out) motion-safe:group-hover:scale-105"
          />
        )}
        {tierCount != null && map.tier != null && (
          <span className="absolute top-2.5 left-2.5">
            <TierBadge tier={map.tier} tierCount={tierCount} />
          </span>
        )}
      </Link>
      <div className="border-border flex flex-1 flex-col gap-2.5 border-t px-4 py-3">
        <Link
          href={href}
          className="font-display text-text hover:text-accent truncate text-sm font-bold transition-colors duration-(--duration-fast)"
        >
          {map.name}
        </Link>
        {record ? (
          <div className="bg-surface-raised flex min-w-0 items-center gap-2 rounded-lg px-2.5 py-1.5">
            <Trophy aria-hidden className="text-gold size-3.5 shrink-0" />
            <RunLink
              runId={record.run_id}
              className="text-text shrink-0 text-xs font-bold tabular-nums decoration-white underline-offset-4 hover:underline focus-visible:underline"
            >
              {formatTime(record.time)}
            </RunLink>
            <Link
              href={`/players/${record.player.steamid64}`}
              className="text-text-muted hover:text-accent ml-auto flex min-w-0 items-center gap-1.5 text-xs font-medium transition-colors duration-(--duration-fast)"
            >
              <span className="truncate">{record.player.name}</span>
              <Avatar
                name={record.player.name}
                src={record.player.avatar_url ?? undefined}
                size="sm"
              />
            </Link>
          </div>
        ) : (
          <div className="border-border text-text-muted flex items-center gap-2 rounded-lg border border-dashed px-2.5 py-1.5 text-xs font-medium">
            <Trophy
              aria-hidden
              className="text-text-subtle size-3.5 shrink-0"
            />
            No record yet
          </div>
        )}
      </div>
    </div>
  );
}
