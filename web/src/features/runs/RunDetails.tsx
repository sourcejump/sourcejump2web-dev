// A run's own page content, loaded on the server: the map and who ran it, the time, the run's numbers, then
// the replay (or a note that there's none), the comments and, for staff, the staff card.
import { ListOrdered, Server, Trophy } from "lucide-react";
import { notFound } from "next/navigation";
import { cache, type ReactNode } from "react";
import { api, type Schemas } from "@/api/client";
import { MapImage } from "@/features/maps/MapImage";
import { REPLAY_ANCHOR } from "@/features/replays/anchor";
import { ReplayPlayer } from "@/features/replays/ReplayPlayer";
import { currentStyles } from "@/features/ruleset/styles";
import { ServerAddress } from "@/features/servers/ServerAddress";
import { serverAddress } from "@/features/servers/serverAddressFormat";
import { RunStaff } from "@/features/staff/runs/RunStaff";
import { Avatar } from "@/ui/Avatar";
import { Badge } from "@/ui/Badge";
import { ButtonLink } from "@/ui/Button";
import { Card } from "@/ui/Card";
import { Flag } from "@/ui/Flag";
import { Link } from "@/ui/Link";
import { placementTextColor } from "@/ui/Medal";
import { classNames } from "@/ui/classNames";
import { TierBadge } from "@/ui/TierBadge";
import { formatAge, formatDate, formatTime, trackName } from "./time";
import { RunComments } from "./RunComments";
import { RunDelta } from "./RunDelta";
import { recordRunnerUp } from "./recordRunnerUp";

/** One request per run, however many components on the page show it. */
export const getRun = cache(async (id: string) => {
  if (!/^\d+$/.test(id)) notFound();
  const result = await api
    .GET("/v1/runs/{id}", { params: { path: { id: Number(id) } } })
    .catch(() => undefined);
  if (result?.response.status === 404) notFound();
  return result?.data;
});

export async function RunDetails({ id }: { id: string }) {
  const [run, styles] = await Promise.all([getRun(id), currentStyles()]);
  if (!run) {
    return (
      <Card>
        <p>This run couldn&apos;t be loaded. Try again in a moment.</p>
      </Card>
    );
  }
  const board = `/maps/${run.map}?style=${encodeURIComponent(run.style)}&track=${run.track}`;
  const worldRecord = run.rank === 1 && !run.invalidated;
  return (
    <>
      <section
        aria-label="Run summary"
        className="border-border bg-surface @container min-w-0 rounded-xl border"
      >
        <div className="flex flex-wrap items-center justify-between gap-5 p-4 sm:p-5">
          <RunHeader
            run={run}
            styleName={styles.name(run.style)}
            board={board}
          />
          <RunTime run={run} worldRecord={worldRecord} />
        </div>
        <RunNumbers run={run} />
        <RunFooter run={run} board={board} />
      </section>
      {run.replay ? (
        <ReplayPlayer
          run={run}
          worldRecord={worldRecord}
          styleNames={Object.fromEntries(
            styles.keys.map((key) => [key, styles.name(key)]),
          )}
        />
      ) : (
        <NoReplay run={run} />
      )}
      <RunComments run={run.id} runner={run.player} />
      <RunStaff run={run} />
    </>
  );
}

/** The map's picture and name with the board's tier, style and track, then who ran it and when. */
function RunHeader({
  run,
  styleName,
  board,
}: {
  run: Schemas["RunDetail"];
  styleName: string;
  board: string;
}) {
  return (
    <header className="flex min-w-0 flex-1 basis-full items-start gap-3 sm:items-center sm:gap-4 @2xl:basis-auto">
      <Link
        href={board}
        className="hidden shrink-0 sm:block"
        aria-label={run.map}
      >
        <MapImage image={run.map_image} size="tile" />
      </Link>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display min-w-0 text-2xl font-bold wrap-anywhere sm:text-3xl">
            <Link href={board} className="hover:text-accent">
              {run.map}
            </Link>
          </h1>
          {run.tier != null && run.tier_count != null && (
            <TierBadge tier={run.tier} tierCount={run.tier_count} />
          )}
          <Badge>{styleName}</Badge>
          <Badge>{trackName(run.track)}</Badge>
        </div>
        <p className="text-text-muted flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
          Run by
          <Link
            href={`/players/${run.player.steamid64}`}
            className="text-text hover:text-accent inline-flex items-center gap-1.5 font-medium"
          >
            <Avatar
              name={run.player.name}
              src={run.player.avatar_url ?? undefined}
              size="sm"
            />
            {run.player.name}
            <Flag code={run.player.country_code} />
          </Link>
          <span aria-hidden>·</span>
          <time dateTime={run.finished_at}>{formatDate(run.finished_at)}</time>
          <span aria-hidden>·</span>
          <span>{formatAge(run.finished_at)}</span>
        </p>
      </div>
    </header>
  );
}

async function RunTime({
  run,
  worldRecord,
}: {
  run: Schemas["RunDetail"];
  worldRecord: boolean;
}) {
  const runnerUp = await recordRunnerUp(run);
  return (
    <div className="flex min-w-0 flex-col gap-1 @2xl:items-end @2xl:text-right">
      {worldRecord && (
        <Badge tone="warning" className="self-start @2xl:self-end">
          <Trophy aria-hidden />
          World record
        </Badge>
      )}
      {run.invalidated && (
        <Badge tone="danger" className="self-start @2xl:self-end">
          Invalidated
        </Badge>
      )}
      <p
        className={classNames(
          "font-display text-3xl leading-none font-bold tabular-nums sm:text-4xl",
          worldRecord && "text-gold",
        )}
      >
        {formatTime(run.time)}
      </p>
      <RunDelta
        time={run.time}
        record={run.world_record_time}
        runnerUp={runnerUp}
      />
      {run.invalidated ? (
        <p className="text-text-muted text-sm">
          Staff invalidated this run, so it isn&apos;t on the leaderboards.
        </p>
      ) : (
        !run.personal_best && (
          <p className="text-text-muted text-sm">
            This run is not {run.player.name}&apos;s current personal best.
          </p>
        )
      )}
    </div>
  );
}

const number = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
const speed = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });

function RunNumbers({ run }: { run: Schemas["RunDetail"] }) {
  const scroll = run.style === "scroll";
  return (
    <dl
      className={classNames(
        "border-border bg-border grid grid-cols-3 gap-px border-y",
        scroll ? "@lg:grid-cols-4 @3xl:grid-cols-7" : "@3xl:grid-cols-6",
      )}
    >
      <Stat
        term="Place"
        className={
          scroll ? "col-span-3 @lg:col-span-2 @3xl:col-span-1" : undefined
        }
      >
        {run.rank == null ? (
          "—"
        ) : (
          <span className={placementTextColor(run.rank)}>#{run.rank}</span>
        )}
      </Stat>
      <Stat term="Jumps">{number.format(run.jumps)}</Stat>
      <Stat term="Strafes">{number.format(run.strafes)}</Stat>
      <Stat term="Sync">{number.format(run.sync)}%</Stat>
      {scroll && <Stat term="Perfs">{number.format(run.perfs)}%</Stat>}
      <Stat term="Avg speed">
        {speed.format(run.avg_velocity)}{" "}
        <span className="text-text-muted text-xs font-normal">u/s</span>
      </Stat>
      <Stat term="Max speed">
        {speed.format(run.max_velocity)}{" "}
        <span className="text-text-muted text-xs font-normal">u/s</span>
      </Stat>
    </dl>
  );
}

function Stat({
  term,
  children,
  className,
}: {
  term: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={classNames(
        "bg-surface-inset flex min-w-0 flex-col gap-1 px-3 py-2.5 @lg:px-4 @lg:py-3",
        className,
      )}
    >
      <dt>
        <span className="text-text-muted text-xs uppercase">{term}</span>
      </dt>
      <dd className="text-base font-bold tabular-nums @lg:text-lg">
        {children}
      </dd>
    </div>
  );
}

async function RunFooter({
  run,
  board,
}: {
  run: Schemas["RunDetail"];
  board: string;
}) {
  const address = run.server_address;
  const directory = address
    ? await api.GET("/v1/servers").catch(() => undefined)
    : undefined;
  const country = directory?.data?.servers.find(
    (server) => serverAddress(server) === address,
  )?.country_code;

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 px-4 py-3 sm:px-5">
      <div className="flex min-w-0 items-start gap-2 sm:items-center">
        {country ? (
          <Flag code={country} size="sm" className="mt-1 sm:mt-0" />
        ) : (
          <Server
            aria-hidden
            className="text-text-muted mt-0.5 size-4 shrink-0 sm:mt-0"
          />
        )}
        <div className="text-text-muted flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums">
          <span className="text-text text-sm font-medium wrap-anywhere max-sm:basis-full">
            {run.server_name}
          </span>
          {address && (
            <>
              <span aria-hidden className="hidden sm:inline">
                ·
              </span>
              <ServerAddress address={address} className="p-0!" />
              <span aria-hidden>·</span>
            </>
          )}
          <span>{number.format(run.tickrate)} tick</span>
          <span aria-hidden>·</span>
          <span>Ruleset v{run.ruleset_version}</span>
        </div>
      </div>
      <ButtonLink href={board} size="sm">
        <ListOrdered aria-hidden />
        Leaderboard
      </ButtonLink>
    </div>
  );
}

/** Where the replay would be, so the page keeps its shape and says why there's nothing to play. */
function NoReplay({ run }: { run: Schemas["RunDetail"] }) {
  return (
    <div
      id={REPLAY_ANCHOR}
      className="border-border bg-surface relative flex h-48 items-center justify-center overflow-hidden rounded-lg border sm:h-64"
    >
      {run.map_image && (
        // The map's picture, dimmed, so the empty space still reads as this map. Decorative only.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={run.map_image.url}
          alt=""
          loading="lazy"
          className="absolute inset-0 size-full object-cover opacity-15 blur-sm"
        />
      )}
      <p className="text-text-muted relative text-sm">
        No replay is available for this run.
      </p>
    </div>
  );
}
