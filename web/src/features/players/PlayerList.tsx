"use client";
import type { Schemas } from "@/api/client";
import { MapImage } from "@/features/maps/MapImage";
import { RunLink } from "@/features/runs/RunLink";
import {
  formatDateTime,
  formatSince,
  formatTime,
  trackName,
} from "@/features/runs/time";
import { Avatar } from "@/ui/Avatar";
import { Badge } from "@/ui/Badge";
import { Flag } from "@/ui/Flag";
import { Link } from "@/ui/Link";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/ui/Table";
import { TierBadge } from "@/ui/TierBadge";
import { ActivityStrip } from "./ActivityStrip";

type LatestRun = Schemas["LatestRun"];

export function PlayerList({
  list: { players, tier_count: tierCount },
  styleNames,
}: {
  list: Schemas["PlayerList"];
  styleNames: Record<string, string>;
}) {
  return (
    <Table
      flush
      aria-label="Players and their latest runs"
      className="[&_table]:table-fixed"
    >
      <TableHead className="bg-surface-raised/60">
        <tr>
          <TableHeaderCell className="h-8 w-2/5 px-3 @2xl:w-1/4">
            Player
          </TableHeaderCell>
          <TableHeaderCell className="h-8 px-3 @xl:px-4">
            <span className="flex items-center justify-between">
              Latest run
              <span className="hidden @3xl:inline">Time</span>
            </span>
          </TableHeaderCell>
          <TableHeaderCell className="hidden h-8 w-44 px-3 @2xl:table-cell">
            Last 30 days
          </TableHeaderCell>
          <TableHeaderCell
            numeric
            className="hidden h-8 w-28 px-3 @xl:table-cell"
          >
            Last active
          </TableHeaderCell>
        </tr>
      </TableHead>
      <TableBody>
        {players.map((player) => {
          const run = player.latest_run;
          const lastActive = run?.finished_at;
          return (
            <TableRow
              key={player.steamid64}
              className="relative hover:has-[[data-run-link]:hover]:bg-transparent"
            >
              <TableCell className="h-13 px-3 py-1">
                <Link
                  href={`/players/${player.steamid64}`}
                  className="hover:text-accent flex items-center gap-2 font-semibold after:absolute after:inset-0"
                >
                  <Avatar
                    name={player.name}
                    src={player.avatar_url ?? undefined}
                    size="sm"
                  />
                  <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 @xl:flex-nowrap @xl:gap-2">
                    <span
                      className="basis-full truncate @xl:basis-auto"
                      title={player.name}
                    >
                      {player.name}
                    </span>
                    {lastActive && (
                      <span className="text-text-muted block truncate text-xs font-normal @xl:hidden">
                        <Since iso={lastActive} />
                      </span>
                    )}
                    {player.country_code && (
                      <span className="hidden @md:contents">
                        <Flag code={player.country_code} />
                      </span>
                    )}
                  </span>
                </Link>
              </TableCell>
              <TableCell className="px-2 py-1">
                {run ? (
                  <span data-run-link className="contents">
                    <RunLink
                      runId={run.run_id}
                      className="group/run hover:bg-surface-overlay relative z-10 flex min-w-0 items-center gap-2 rounded-md px-1 py-1 transition-colors duration-(--duration-fast) @xl:px-2"
                    >
                      {run.map_image && (
                        <MapImage
                          image={run.map_image}
                          size="thumb"
                          className="hidden @xl:block"
                        />
                      )}
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span
                            className="group-hover/run:text-accent truncate font-semibold"
                            title={run.map}
                          >
                            {run.map}
                          </span>
                          {run.tier != null && tierCount != null && (
                            <span className="hidden @md:contents">
                              <TierBadge
                                tier={run.tier}
                                tierCount={tierCount}
                              />
                            </span>
                          )}
                        </span>
                        <span className="@3xl:hidden">
                          <LatestTime run={run} />
                        </span>
                        <span className="text-text-muted flex min-w-0 items-center gap-1.5 text-xs">
                          <span className="truncate">
                            {[
                              styleNames[run.style] ?? run.style,
                              run.track > 0 && trackName(run.track),
                              run.placement != null && `#${run.placement}`,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                          <span className="ml-auto shrink-0 @3xl:hidden">
                            <Highlight run={run} compact />
                          </span>
                        </span>
                      </span>
                      <span className="hidden shrink-0 flex-col items-end gap-0.5 @3xl:flex">
                        <LatestTime run={run} />
                        <Highlight run={run} />
                      </span>
                    </RunLink>
                  </span>
                ) : (
                  <span className="text-text-muted px-1 text-xs">
                    No 2.0 runs
                  </span>
                )}
              </TableCell>
              <TableCell className="hidden px-3 @2xl:table-cell">
                <ActivityStrip days={player.activity} />
              </TableCell>
              <TableCell
                numeric
                className="text-text-muted hidden px-3 text-xs @xl:table-cell"
              >
                {lastActive ? <Since iso={lastActive} /> : "–"}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function LatestTime({ run }: { run: LatestRun }) {
  return (
    <span className="text-text text-xs font-semibold tabular-nums">
      {formatTime(run.time)}
    </span>
  );
}

/** How long ago the run finished. Counted from now, which differs between the server's render and the browser's. */
function Since({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} title={formatDateTime(iso)} suppressHydrationWarning>
      {formatSince(iso)}
    </time>
  );
}

/**
 * What the run did, when it did something: a world record, a new personal best (by how much), or the player's
 * first finish on that board. A run that didn't beat their best shows nothing.
 */
function Highlight({
  run,
  compact = false,
}: {
  run: LatestRun;
  compact?: boolean;
}) {
  const className = "h-4 px-1 font-medium normal-case tracking-normal";
  if (run.world_record) {
    const lead = (run.runner_up_time ?? run.time) - run.time;
    const gain = lead > 0 ? formatTime(lead) : "0.000";
    return (
      <Badge
        tone="accent"
        className={className}
        title={gain === "0.000" ? "World record" : "Lead over second place"}
      >
        {gain === "0.000" ? "WR" : `WR −${gain}`}
      </Badge>
    );
  }
  if (run.placement == null) return null;
  if (run.previous_best == null) {
    return (
      <Badge className={className} title="First finish">
        {compact ? "First" : "First finish"}
      </Badge>
    );
  }
  const gain = formatTime(run.previous_best - run.time);
  return (
    <Badge
      tone="success"
      className={className}
      title={
        gain === "0.000" ? "Personal best" : `Personal best by ${gain} seconds`
      }
    >
      {gain === "0.000" ? "PB" : `PB −${gain}`}
    </Badge>
  );
}
