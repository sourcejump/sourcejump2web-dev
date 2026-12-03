// Map photography, identity and run results are separate regions with independent link targets.
import { Clock3, Flag, Play, Trophy, Users } from "lucide-react";
import type { Schemas } from "@/api/client";
import { REPLAY_ANCHOR } from "@/features/replays/anchor";
import { formatGap, formatTime } from "@/features/runs/time";
import { Link } from "@/ui/Link";
import { RunLink } from "@/features/runs/RunLink";
import { TierBadge } from "@/ui/TierBadge";
import { MapImage } from "./MapImage";

function RunActions({
  run,
  record,
}: {
  run: Schemas["PlacedTime"];
  record?: number;
}) {
  const gap = record != null ? run.time - record : undefined;
  const href = `/runs/${run.run_id}`;
  const time = formatTime(run.time);
  const delta = gap != null && gap > 0 ? formatGap(gap) : undefined;
  return (
    <div className="flex shrink-0 items-center gap-1">
      <RunLink
        aria-label={`Run details: ${run.player.name}, ${time}`}
        runId={run.run_id}
        className="group/time flex items-baseline gap-1 font-sans whitespace-nowrap tabular-nums"
      >
        <span
          className={`py-1 font-medium decoration-current underline-offset-2 group-hover/time:underline ${run.place === 1 ? "text-gold" : "text-text"}`}
        >
          {time}
        </span>
        {delta && (
          <span
            aria-hidden
            title="Gap to world record"
            className="text-danger text-xs"
          >
            ({delta})
          </span>
        )}
      </RunLink>
      <Link
        href={`${href}#${REPLAY_ANCHOR}`}
        aria-label={`Watch replay: ${run.player.name}, ${time}`}
        title="Watch replay"
        className="text-text-muted hover:text-text hover:bg-surface-raised inline-flex size-6 items-center justify-center rounded-md transition-colors"
      >
        <Play aria-hidden className="size-3" fill="currentColor" />
      </Link>
    </div>
  );
}

export function MapTile({
  map,
  href,
  tierCount,
  signInHref,
}: {
  map: Schemas["MapSummary"];
  href: string;
  tierCount: number | null | undefined;
  signInHref?: string;
}) {
  const top = (map.top ?? []).slice(0, 3);
  const record = top.find((entry) => entry.place === 1)?.time;
  const mine = map.viewer_time;
  return (
    <article className="group/card border-border bg-surface focus-within:border-text/30 hover:border-text/30 flex h-full min-w-0 flex-col overflow-hidden rounded-xl border transition-colors duration-(--duration-fast)">
      <Link href={href} className="group block" aria-label={`Open ${map.name}`}>
        <div className="overflow-hidden">
          <MapImage
            image={map.image}
            size="card"
            className="block rounded-none border-0 transition-transform duration-500 ease-out motion-safe:group-hover/card:scale-103 motion-safe:group-focus-visible:scale-103"
          />
        </div>
        <div className="px-4 pt-3 pb-3">
          <h2
            className="font-display group-hover:text-accent truncate text-lg font-bold tracking-tight"
            title={map.name}
          >
            {map.name}
          </h2>
          <div className="text-text-muted mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-2">
              {map.tier != null && tierCount != null && (
                <TierBadge tier={map.tier} tierCount={tierCount} />
              )}
              <span className="inline-flex items-center gap-1">
                <Users aria-hidden className="size-3" />
                {map.players} {map.players === 1 ? "player" : "players"}
              </span>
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
      {top.length ? (
        <div className="border-border mx-4 flex-1 border-t py-2">
          <div className="text-text-muted mb-1 flex items-center justify-between pr-7 text-xs font-medium">
            <span>Fastest runs</span>
            <span>Time</span>
          </div>
          <ol aria-label="Fastest runs">
            {top.map((entry) => (
              <li
                key={entry.run_id}
                className="flex min-h-7 items-center gap-2 text-sm"
              >
                <span
                  aria-label={`Rank ${entry.place}`}
                  className="text-text-muted w-4 shrink-0 text-center text-xs tabular-nums"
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
                <Link
                  href={`/players/${entry.player.steamid64}`}
                  title={entry.player.name}
                  className="hover:text-accent mr-auto min-w-0 truncate py-1 transition-colors"
                >
                  {entry.player.steamid64 === mine?.player.steamid64
                    ? "You"
                    : entry.player.name}
                </Link>
                <RunActions run={entry} />
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <div className="border-border text-text-muted mx-4 flex min-h-14 flex-1 items-center gap-2 border-t py-3 text-xs">
          <Clock3 aria-hidden className="size-4 shrink-0" />
          No times in this style
        </div>
      )}
      <div className="border-border bg-surface-raised/40 text-text-muted flex min-h-10 items-center gap-2 border-t px-4 text-xs">
        <span className="text-text font-medium">Your PB</span>
        {mine ? (
          <>
            <span>#{mine.place}</span>
            <div className="ml-auto">
              <RunActions run={mine} record={record} />
            </div>
          </>
        ) : (
          <>
            <span>—</span>
            {signInHref ? (
              <a
                className="border-border hover:border-border-strong hover:text-text ml-auto rounded-md border px-2 py-1 font-medium"
                href={signInHref}
              >
                Sign in
              </a>
            ) : (
              <span className="ml-auto">Not finished</span>
            )}
          </>
        )}
      </div>
    </article>
  );
}
