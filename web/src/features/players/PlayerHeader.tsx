// The top of a player's pages: avatar, name, flag and Steam profile link, with the Profile / Manage switch for
// staff. It sits in the player's layout, so switching to the Manage view keeps it in place.
import { ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";
import type { Schemas } from "@/api/client";
import { signedInPlayer } from "@/features/auth/signedInPlayer";
import { getMap } from "@/features/maps/mapDetail";
import { MapImage } from "@/features/maps/MapImage";
import { RelativeDate } from "@/features/runs/RelativeDate";
import { RunLink } from "@/features/runs/RunLink";
import { formatTime } from "@/features/runs/time";
import { getStaffPlayer } from "@/features/staff/players/staffPlayer";
import { Avatar } from "@/ui/Avatar";
import { Badge } from "@/ui/Badge";
import { Flag } from "@/ui/Flag";
import { Link } from "@/ui/Link";
import { placementTextColor } from "@/ui/Medal";
import { PathTabs } from "@/ui/PathTabs";
import { getPlayer } from "./playerDetail";
import { PlayerDetails } from "./PlayerDetails";

export async function PlayerHeader({ steamid }: { steamid: string }) {
  const [result, me] = await Promise.all([
    getPlayer(steamid),
    signedInPlayer(),
  ]);
  const profile = result?.data;
  const featured = profile ? featuredBest(profile) : undefined;
  const manager = managesPlayers(me?.privileges);
  const [staffResult, mapResult] = await Promise.all([
    manager ? getStaffPlayer(steamid) : undefined,
    featured ? getMap(featured.map) : undefined,
  ]);
  const staffView =
    staffResult && "data" in staffResult ? staffResult.data : undefined;
  const player: Schemas["PlayerRef"] | undefined = profile ?? staffView?.player;
  if (!player) {
    if (result?.response.status === 404 || result?.response.status === 422) {
      notFound();
    }
    return null;
  }
  const isOwn = me?.steamid64 === player.steamid64;
  const banned = staffView?.bans?.some((ban) => ban.active) ?? false;
  const cover = mapResult?.data?.images[0];

  return (
    <div className="border-border bg-surface overflow-hidden rounded-xl border">
      <div className="relative isolate flex min-h-44 sm:min-h-48">
        {cover && (
          <>
            <MapImage
              image={cover}
              size="banner"
              priority
              className="absolute inset-0"
            />
            <div
              aria-hidden
              className="from-bg via-bg/85 to-bg/20 pointer-events-none absolute inset-0 bg-linear-to-r"
            />
            <div
              aria-hidden
              className="from-bg/35 to-bg/10 pointer-events-none absolute inset-0 bg-linear-to-t via-transparent"
            />
          </>
        )}
        <header className="motion-enter relative flex w-full flex-wrap items-end justify-between gap-4 p-4 sm:p-5">
          <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
            <Avatar
              name={player.name}
              src={player.avatar_url ?? undefined}
              size="xl"
              className="border-bg border-2 max-sm:size-16"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <div className="flex min-w-0 items-center gap-2">
                  <h1 className="font-display min-w-0 text-3xl leading-normal font-semibold break-words sm:text-4xl">
                    {player.name}
                  </h1>
                  <Flag
                    code={player.country_code}
                    size="md"
                    className="translate-y-px"
                    hint={
                      isOwn && !player.country_code
                        ? "Your Steam profile has no country. Pick one in your profile setup, or set one on Steam and it shows here after your next sign-in."
                        : undefined
                    }
                  />
                </div>
                {banned && <Badge tone="danger">Banned</Badge>}
              </div>
              <div className="text-text/80 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <a
                  href={`https://steamcommunity.com/profiles/${player.steamid64}`}
                  rel="noreferrer"
                  target="_blank"
                  className="hover:text-text inline-flex items-center gap-1"
                >
                  Steam profile
                  <ExternalLink aria-hidden className="size-3.5" />
                </a>
                {profile?.last_run_at && (
                  <span>
                    Last run <RelativeDate iso={profile.last_run_at} />
                  </span>
                )}
              </div>
              {featured && (
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-5">
                  <span className="text-text-muted">Featured PB</span>
                  <Link
                    href={`/maps/${featured.map}?style=${featured.style}`}
                    className="hover:text-accent min-w-0 font-semibold break-words"
                  >
                    {featured.map}
                  </Link>
                  <span className="inline-flex items-center gap-2">
                    <span
                      className={
                        placementTextColor(featured.rank) ?? "text-text-muted"
                      }
                    >
                      #{featured.rank}
                    </span>
                    <RunLink
                      runId={featured.run_id}
                      className="text-text tabular-nums decoration-white underline-offset-4 hover:underline focus-visible:underline"
                    >
                      {formatTime(featured.time)}
                    </RunLink>
                  </span>
                </div>
              )}
            </div>
          </div>
          {/* A player SourceJump hasn't seen has no profile to switch to. */}
          {manager && profile && (
            <PathTabs
              label="View"
              className="ml-auto self-end"
              tabs={[
                { href: `/players/${player.steamid64}`, label: "Profile" },
                {
                  href: `/players/${player.steamid64}/manage`,
                  label: "Manage",
                },
              ]}
            />
          )}
        </header>
      </div>
      {profile && <PlayerDetails player={profile} me={me} />}
    </div>
  );
}

/** Choose the strongest placement in the first PB pages carried by the profile. */
function featuredBest(profile: Schemas["PlayerProfile"]) {
  const candidates = profile.styles
    .flatMap((style) => style.personal_bests)
    .filter(
      (pb): pb is Schemas["PersonalBest"] & { rank: number } =>
        !pb.legacy && pb.rank != null,
    );
  return candidates.toSorted(
    (a, b) =>
      a.rank - b.rank ||
      (b.finished_at ? Date.parse(b.finished_at) : 0) -
        (a.finished_at ? Date.parse(a.finished_at) : 0) ||
      a.map.localeCompare(b.map, "en"),
  )[0];
}

/** Who sees the Manage view: staff who can act on players. The API checks each privilege again. */
export function managesPlayers(
  privileges: readonly Schemas["Privilege"][] | undefined,
): boolean {
  return (
    privileges?.some(
      (p) =>
        p === "manage_bans" ||
        p === "invalidate_runs" ||
        p === "manage_privileges",
    ) ?? false
  );
}
