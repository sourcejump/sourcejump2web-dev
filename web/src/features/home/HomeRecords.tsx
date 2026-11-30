// The newest world records, one per map: the player, the map with its tier, then the time (which opens the
// run's stats), how much it took off the previous record, and a button straight to the replay.
import { Timer } from "lucide-react";
import { avatarSrc } from "@/features/players/avatarSrc";
import { ReplayLink } from "@/features/replays/ReplayLink";
import { RunLink } from "@/features/runs/RunLink";
import { formatSince, formatTime, trackName } from "@/features/runs/time";
import { Avatar } from "@/ui/Avatar";
import { Flag } from "@/ui/Flag";
import { Link } from "@/ui/Link";
import { TierBadge } from "@/ui/TierBadge";
import { type RecentRun, runMapHref } from "./homeFormat";
import { Empty, Panel } from "./HomePanel";

// Each row borrows the list's columns (a subgrid), so the map column starts at the same place on every row
// however wide that row's time is.
const columns =
  "grid grid-cols-fill-auto items-center gap-4 @xl:col-span-full @xl:grid-cols-subgrid";

export function HomeRecords({
  runs,
  mapTiers,
  tierCount,
  className,
}: {
  /** Already one per map, newest first. */
  runs: RecentRun[] | undefined;
  /** Main-track tiers for bonus records, which come without one. */
  mapTiers?: Record<string, number>;
  tierCount?: number | null;
  className?: string;
}) {
  return (
    <Panel
      title="Latest records"
      href="/activity?show=records"
      icon={Timer}
      className={className}
    >
      {!runs ? (
        <Empty>Couldn&apos;t load records.</Empty>
      ) : runs.length === 0 ? (
        <Empty>No world records yet.</Empty>
      ) : (
        <ol className="@xl:grid-cols-player-map-time flex flex-1 flex-col @xl:grid @xl:gap-x-4">
          {runs.map((run) => (
            <RecordRow
              key={run.run_id}
              run={run}
              tier={run.tier ?? mapTiers?.[run.map]}
              tierCount={tierCount}
            />
          ))}
        </ol>
      )}
    </Panel>
  );
}

function RecordRow({
  run,
  tier,
  tierCount,
}: {
  run: RecentRun;
  tier: number | undefined;
  tierCount?: number | null;
}) {
  const player = `/players/${run.player.steamid64}`;
  const map = (
    <span className="flex min-w-0 items-center gap-2">
      {/* A fixed slot, so every map name starts at the same place whatever the badge's width. */}
      <span className="flex w-9 shrink-0">
        {tierCount != null && tier != null && (
          <TierBadge tier={tier} tierCount={tierCount} />
        )}
      </span>
      <Link
        href={runMapHref(run)}
        className="hover:text-accent min-w-0 truncate text-sm"
      >
        {run.map}
        {run.track > 0 && (
          <span className="text-text-subtle"> · {trackName(run.track)}</span>
        )}
      </Link>
    </span>
  );

  return (
    <li
      className={`${columns} border-border hover:bg-surface-raised/50 flex-1 border-b px-4 py-2 transition-colors duration-(--duration-fast) last:border-0`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <Link href={player} tabIndex={-1} aria-hidden className="shrink-0">
          <Avatar
            name={run.player.name}
            src={avatarSrc(run.player)}
            size="md"
          />
        </Link>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-2">
            <Link
              href={player}
              className="hover:text-accent truncate text-sm font-semibold"
            >
              {run.player.name}
            </Link>
            <Flag code={run.player.country_code} />
          </span>
          <span className="text-text-muted @xl:hidden">{map}</span>
        </div>
      </div>

      <div className="text-text-muted hidden min-w-0 @xl:block">{map}</div>

      <div className="flex items-center gap-3 justify-self-end">
        <div className="flex flex-col items-end gap-0.5">
          <span className="flex items-baseline gap-1.5">
            <RunLink
              runId={run.run_id}
              className="hover:text-accent text-sm font-bold tabular-nums transition-colors duration-(--duration-fast)"
            >
              {formatTime(run.time)}
            </RunLink>
            {run.gap != null && run.gap < 0 ? (
              <span className="text-success text-2xs font-mono tabular-nums">
                (−{formatTime(-run.gap)})
              </span>
            ) : (
              <span className="text-success text-2xs font-bold tracking-wider">
                NEW
              </span>
            )}
          </span>
          <time
            dateTime={run.finished_at}
            className="text-text-subtle text-2xs tabular-nums"
            suppressHydrationWarning
          >
            {formatSince(run.finished_at)}
          </time>
        </div>
        <ReplayLink
          runId={run.run_id}
          label={`Watch ${run.player.name}'s replay on ${run.map}`}
          className="border-border bg-surface-raised text-text-muted hover:border-accent/40 hover:bg-accent-soft hover:text-accent grid size-8 shrink-0 place-items-center rounded-lg border transition-colors duration-(--duration-fast)"
        />
      </div>
    </li>
  );
}
