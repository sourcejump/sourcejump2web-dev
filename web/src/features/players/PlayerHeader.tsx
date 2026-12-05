// The top of a player's pages: avatar, name, flag and Steam profile link, with the Profile / Manage switch for
// staff. It sits in the player's layout, so switching to the Manage view keeps it in place.
import { ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";
import type { Schemas } from "@/api/client";
import { signedInPlayer } from "@/features/auth/signedInPlayer";
import { getMap } from "@/features/maps/mapDetail";
import { RelativeDate } from "@/features/runs/RelativeDate";
import { getStaffPlayer } from "@/features/staff/players/staffPlayer";
import { Avatar } from "@/ui/Avatar";
import { Badge } from "@/ui/Badge";
import { Flag } from "@/ui/Flag";
import { PathTabs } from "@/ui/PathTabs";
import { getPlayer } from "./playerDetail";
import { PlayerDetails, countryOptions } from "./PlayerDetails";
import { ProfileBadges } from "./ProfileBadges";
import { FeaturedProfileMap, ProfileBanner } from "./ProfileBanner";
import { getPlayerShowcase } from "./playerShowcase";

export async function PlayerHeader({ steamid }: { steamid: string }) {
  const [result, me] = await Promise.all([
    getPlayer(steamid),
    signedInPlayer(),
  ]);
  const profile = result?.data;
  const ownsProfile = !!profile && me?.steamid64 === profile.steamid64;
  const featured = profile ? featuredBest(profile) : undefined;
  const manager = managesPlayers(me?.privileges);
  const [staffResult, mapResult, showcase, countries] = await Promise.all([
    manager ? getStaffPlayer(steamid) : undefined,
    featured ? getMap(featured.map) : undefined,
    profile ? getPlayerShowcase(profile.steamid64) : undefined,
    ownsProfile ? countryOptions() : [],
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
  const badges = showcase?.badges ?? [];

  return (
    <div className="border-border bg-surface overflow-hidden rounded-xl border">
      <ProfileBanner
        key={`${player.steamid64}:${showcase?.background?.image.id ?? ""}`}
        steamid={player.steamid64}
        background={showcase?.background ?? null}
        defaultMap={featured?.map}
        defaultImage={mapResult?.data?.images[0]}
        settings={ownsProfile ? { player: profile, countries } : undefined}
      >
        <header className="motion-enter relative mt-auto flex w-full flex-wrap items-end justify-between gap-4 p-4 sm:p-5">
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
              <FeaturedProfileMap />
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
      </ProfileBanner>
      {profile && <ProfileBadges badges={badges} />}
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
