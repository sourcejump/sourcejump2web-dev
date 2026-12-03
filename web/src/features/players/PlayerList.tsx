"use client";
import type { Schemas } from "@/api/client";
import { MapImage } from "@/features/maps/MapImage";
import { runMapHref } from "@/features/runs/runMapHref";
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
          <TableHeaderCell className="hidden h-8 w-48 px-3 @2xl:table-cell">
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
            <TableRow key={player.steamid64} className="relative">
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
                      data-tooltip={player.name}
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
                  <div className="flex min-w-0 items-center gap-2 px-1 @xl:px-2">
                    {run.map_image && (
                      <MapImage
                        image={run.map_image}
                        size="thumb"
                        className="hidden @xl:block"
                      />
                    )}
                    <div className="grid-cols-fill-auto grid min-w-0 flex-1 items-center gap-x-2 gap-y-0.5">
                      <div className="col-span-2 flex min-w-0 items-center gap-1.5 @3xl:col-span-1">
                        <Link
                          href={runMapHref(run)}
                          className="hover:text-accent focus-visible:text-accent relative z-10 -mx-1 -my-1 flex min-w-0 px-1 py-1 text-sm font-semibold"
                          data-tooltip={run.map}
                        >
                          <span className="wrap-anywhere whitespace-normal @xl:truncate">
                            {run.map}
                          </span>
                        </Link>
                        {run.tier != null && tierCount != null && (
                          <span className="-order-1 shrink-0 @xl:order-none">
                            <TierBadge tier={run.tier} tierCount={tierCount} />
                          </span>
                        )}
                      </div>
                      <div className="text-text-muted flex min-w-0 items-baseline gap-x-1 text-xs whitespace-nowrap tabular-nums @3xl:contents">
                        {run.placement != null && (
                          <span className="@3xl:hidden">
                            #{run.placement} ·
                          </span>
                        )}
                        <RunLink
                          runId={run.run_id}
                          className="text-text relative z-10 -mx-1 -my-1 w-fit px-1 py-1 font-semibold whitespace-nowrap tabular-nums decoration-white underline-offset-4 hover:underline focus-visible:underline @3xl:justify-self-end @3xl:text-xs"
                        >
                          {formatTime(run.time)}
                        </RunLink>
                        <span
                          className="text-text-muted truncate @3xl:text-xs"
                          data-tooltip={styleNames[run.style] ?? run.style}
                        >
                          <span aria-hidden className="@3xl:hidden">
                            ·{" "}
                          </span>
                          {[
                            styleNames[run.style] ?? run.style,
                            run.track > 0 && trackName(run.track),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                          {run.placement != null && (
                            <span className="hidden @3xl:inline">{` · #${run.placement}`}</span>
                          )}
                        </span>
                      </div>
                      <span className="justify-self-end">
                        <Highlight run={run} />
                      </span>
                    </div>
                  </div>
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

/** How long ago the run finished. Counted from now, which differs between the server's render and the browser's. */
function Since({ iso }: { iso: string }) {
  return (
    <time
      dateTime={iso}
      data-tooltip={formatDateTime(iso)}
      suppressHydrationWarning
    >
      {formatSince(iso)}
    </time>
  );
}

/**
 * What the run did, when it did something: a world record, a new personal best (by how much), or the player's
 * first finish on that board. A run that didn't beat their best shows nothing.
 */
function Highlight({ run }: { run: LatestRun }) {
  const className = "h-4 px-1 font-medium normal-case tracking-normal";
  if (run.world_record) {
    const lead = (run.runner_up_time ?? run.time) - run.time;
    const gain = lead > 0 ? formatTime(lead) : "0.000";
    return (
      <Badge
        tone="accent"
        className={className}
        data-tooltip={
          gain === "0.000" ? "World record" : "Lead over second place"
        }
      >
        {gain === "0.000" ? "WR" : `WR −${gain}`}
      </Badge>
    );
  }
  if (run.placement == null) return null;
  if (run.previous_best == null) {
    return (
      <Badge className={className} data-tooltip="First finish">
        <span className="@3xl:hidden">First</span>
        <span className="hidden @3xl:inline">First finish</span>
      </Badge>
    );
  }
  const gain = formatTime(run.previous_best - run.time);
  return (
    <Badge
      tone="success"
      className={className}
      data-tooltip={
        gain === "0.000" ? "Personal best" : `Personal best by ${gain} seconds`
      }
    >
      {gain === "0.000" ? "PB" : `PB −${gain}`}
    </Badge>
  );
}
