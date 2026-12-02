// Map photography, identity and run results are separate regions with independent link targets.
import { ArrowUpRight, Flag, Trophy, Users } from "lucide-react";
import type { Schemas } from "@/api/client";
import { formatTime } from "@/features/runs/time";
import { Link } from "@/ui/Link";
import { TierBadge } from "@/ui/TierBadge";
import { MapImage } from "./MapImage";

export function MapTile({
  map,
  href,
  tierCount,
  signedIn,
}: {
  map: Schemas["MapSummary"];
  href: string;
  tierCount: number | null | undefined;
  signedIn: boolean;
}) {
  const top = (map.top ?? []).slice(0, 3);
  const mine = map.viewer_time;
  return (
    <article className="border-border bg-surface hover:border-border-strong flex h-full min-w-0 flex-col overflow-hidden rounded-xl border transition-colors">
      <Link href={href} className="group block" aria-label={`Open ${map.name}`}>
        <MapImage
          image={map.image}
          size="card"
          className="block rounded-none border-0"
        />
        <div className="px-4 pt-3.5 pb-3">
          <div className="flex items-center gap-2">
            <h2
              className="font-display group-hover:text-accent min-w-0 flex-1 truncate text-lg font-bold tracking-tight"
              title={map.name}
            >
              {map.name}
            </h2>
            <ArrowUpRight
              aria-hidden
              className="text-text-subtle group-hover:text-accent size-4 shrink-0"
            />
          </div>
          <div className="text-text-muted mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            {map.tier != null && tierCount != null && (
              <TierBadge tier={map.tier} tierCount={tierCount} />
            )}
            <span className="inline-flex items-center gap-1">
              <Users aria-hidden className="size-3" />
              {map.players} {map.players === 1 ? "player" : "players"}
            </span>
            {map.bonuses > 0 && (
              <span className="inline-flex items-center gap-1">
                <Flag aria-hidden className="size-3" />
                {map.bonuses} {map.bonuses === 1 ? "bonus" : "bonuses"}
              </span>
            )}
          </div>
        </div>
      </Link>
      <div className="border-border mx-4 flex-1 border-t py-2">
        <div className="text-text-subtle mb-1 flex items-center justify-between text-xs font-medium">
          <span>Fastest runs</span>
          <span>Time</span>
        </div>
        <ol aria-label="Fastest runs">
          {top.map((entry) => (
            <li key={entry.run_id}>
              <Link
                href={`/runs/${entry.run_id}`}
                className="hover:bg-surface-raised -mx-1.5 flex min-h-7 items-center gap-2 rounded px-1.5 text-sm"
              >
                <span
                  className="text-text-muted w-4 shrink-0 text-center text-xs tabular-nums"
                  aria-label={`Rank ${entry.place}`}
                >
                  {entry.place === 1 ? (
                    <Trophy
                      aria-hidden
                      className="text-gold mx-auto size-3.5"
                    />
                  ) : (
                    entry.place
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {entry.player.steamid64 === mine?.player.steamid64
                    ? "You"
                    : entry.player.name}
                </span>
                <span className="font-mono font-medium tabular-nums">
                  {formatTime(entry.time)}
                </span>
              </Link>
            </li>
          ))}
        </ol>
        {top.length === 0 && (
          <p className="text-text-muted py-2 text-sm">
            No times in this style yet.
          </p>
        )}
      </div>
      {signedIn && (
        <div className="border-border text-text-muted flex items-center justify-between gap-2 border-t px-4 py-2 text-xs">
          <span>Your best</span>
          {mine ? (
            <Link
              className="text-accent font-mono"
              href={`/runs/${mine.run_id}`}
            >
              #{mine.place} · {formatTime(mine.time)}
            </Link>
          ) : (
            <span>Not finished</span>
          )}
        </div>
      )}
    </article>
  );
}
