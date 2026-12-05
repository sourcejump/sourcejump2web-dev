import type { Schemas } from "@/api/client";
import { ReplayCell, ReplayHeaderCell } from "@/features/replays/ReplayLink";
import { runMapHref } from "@/features/runs/runMapHref";
import { RunLink } from "@/features/runs/RunLink";
import {
  formatDateTime,
  formatGap,
  formatSince,
  formatTime,
  trackName,
} from "@/features/runs/time";
import { Avatar } from "@/ui/Avatar";
import { Badge } from "@/ui/Badge";
import { classNames } from "@/ui/classNames";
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

type Run = Schemas["RecentRun"];

export function RecentRunTable({
  runs,
  tierCount,
  styleNames,
}: {
  runs: Run[];
  tierCount?: number | null;
  styleNames: Record<string, string>;
}) {
  return (
    <Table
      flush
      aria-label="Recent runs"
      className="[&_table]:table-fixed [&_th:last-child]:w-9"
    >
      <TableHead className="bg-surface-raised/60">
        <tr>
          <TableHeaderCell className="h-8 px-2! @xs:w-1/3 @xl:w-1/4 @xl:px-4!">
            <span className="@xs:hidden">Player / map</span>
            <span className="hidden @xs:inline">Player</span>
          </TableHeaderCell>
          <TableHeaderCell className="hidden h-8 px-2! @xs:table-cell @xl:px-4!">
            Map
          </TableHeaderCell>
          <TableHeaderCell className="hidden h-8 w-28 @2xl:table-cell">
            Finished
          </TableHeaderCell>
          <TableHeaderCell
            numeric
            className="h-8 w-36 pr-1.5 @xs:w-28 @xl:w-48 @2xl:w-52"
          >
            Time
          </TableHeaderCell>
          <ReplayHeaderCell />
        </tr>
      </TableHead>
      <TableBody>
        {runs.map((run) => {
          const board = [
            styleNames[run.style] ?? run.style,
            run.track > 0 && trackName(run.track),
          ]
            .filter(Boolean)
            .join(" · ");
          const currentRecord = run.current_record_id === run.run_id;
          const currentTime = run.current_record_time;
          const currentGap =
            currentTime == null
              ? null
              : Math.round((run.time - currentTime) * 1_000) / 1_000;
          const gap = currentRecord
            ? run.gap
            : currentGap == null
              ? run.gap
              : currentGap >= 0
                ? currentGap
                : null;
          const firstRecord = run.world_record && run.gap == null;
          const gapLabel = currentRecord
            ? "Improvement over the previous world record"
            : currentTime != null
              ? run.world_record
                ? "Former world record · Gap to current world record"
                : "Gap to current world record"
              : "Gap to the world record at the time";
          return (
            <TableRow
              key={run.run_id}
              className="group relative [&_td:last-child_a]:relative [&_td:last-child_a]:z-10"
            >
              <TableCell className="px-2! @xl:px-4!">
                <div className="flex min-w-0 items-center gap-1.5 @xl:gap-2">
                  <span className="hidden @xs:contents">
                    <Avatar
                      name={run.player.name}
                      src={run.player.avatar_url ?? undefined}
                      size="sm"
                    />
                  </span>
                  <div className="min-w-0 flex-1 py-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <Avatar
                        name={run.player.name}
                        src={run.player.avatar_url ?? undefined}
                        size="xs"
                        className="@xs:hidden"
                      />
                      <Link
                        href={`/players/${run.player.steamid64}`}
                        data-tooltip={run.player.name}
                        className="group-hover:text-accent group-has-[.row-action:hover]:text-text truncate font-semibold after:absolute after:inset-0"
                      >
                        {run.player.name}
                      </Link>
                      <span className="hidden shrink-0 @lg:contents">
                        <Flag code={run.player.country_code} />
                      </span>
                    </div>
                    <Link
                      href={runMapHref(run)}
                      data-tooltip={`${run.map} · ${board}`}
                      className="row-action text-text hover:text-accent focus-visible:text-accent relative z-10 -mx-1 -my-1 block w-fit max-w-full px-1 py-1 text-xs font-medium wrap-anywhere whitespace-normal @xs:hidden"
                    >
                      {run.map}
                    </Link>
                    <span className="text-text-muted block truncate text-xs @2xl:hidden">
                      <span className="@xs:hidden">{board} · </span>
                      <Since iso={run.finished_at} />
                    </span>
                  </div>
                </div>
              </TableCell>
              <TableCell className="hidden px-2! @xs:table-cell @xl:px-4!">
                <div className="flex min-w-0 items-center gap-1.5">
                  <Link
                    href={runMapHref(run)}
                    data-tooltip={run.map}
                    className="row-action hover:text-accent focus-visible:text-accent relative z-10 -mx-1 -my-1 min-w-0 px-1 py-1 text-xs font-semibold wrap-anywhere whitespace-normal @xl:truncate @xl:text-sm"
                  >
                    {run.map}
                  </Link>
                  {run.tier != null && tierCount != null && (
                    <span className="hidden shrink-0 @xl:inline-flex">
                      <TierBadge tier={run.tier} tierCount={tierCount} />
                    </span>
                  )}
                </div>
                <div
                  className="text-text-muted truncate text-xs"
                  data-tooltip={board}
                >
                  {board}
                </div>
              </TableCell>
              <TableCell className="text-text-muted hidden text-xs @2xl:table-cell">
                <Since iso={run.finished_at} />
              </TableCell>
              <TableCell numeric className="pr-1.5 pl-1">
                <div className="flex flex-wrap items-center justify-end gap-x-1.5 gap-y-0.5 py-1.5 tabular-nums @xl:flex-nowrap">
                  {currentRecord ? (
                    <Badge
                      tone="accent"
                      className="h-4 shrink-0 px-1 tracking-normal normal-case"
                    >
                      WR
                    </Badge>
                  ) : !run.world_record && run.placement != null ? (
                    <span className="text-text-muted shrink-0 text-xs">
                      #{run.placement}
                    </span>
                  ) : null}
                  <RunLink
                    runId={run.run_id}
                    className="row-action group/time relative z-10 order-first basis-full whitespace-nowrap after:absolute after:-inset-1 @xl:order-none @xl:basis-auto"
                  >
                    <span className="font-semibold decoration-white underline-offset-4 group-hover/time:underline group-focus-visible/time:underline">
                      {formatTime(run.time)}
                    </span>
                  </RunLink>
                  {firstRecord ? (
                    <span
                      className="text-success shrink-0 text-xs font-bold"
                      data-tooltip="First world record on this board"
                    >
                      NEW
                    </span>
                  ) : (
                    gap != null && <Gap gap={gap} label={gapLabel} />
                  )}
                </div>
              </TableCell>
              <ReplayCell runId={run.run_id} hasReplay={run.has_replay} />
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function Gap({ gap, label }: { gap: number; label: string }) {
  return (
    <span
      className={classNames(
        "shrink-0 text-xs font-medium",
        gap < 0 ? "text-success" : gap > 0 ? "text-danger" : "text-text-muted",
      )}
      data-tooltip={label}
    >
      (
      {gap < 0
        ? `−${formatTime(-gap)}`
        : gap > 0
          ? formatGap(gap)
          : formatTime(0)}
      )
    </span>
  );
}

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
