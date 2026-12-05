import {
  Activity,
  Award,
  Ban,
  History,
  ShieldCheck,
  Timer,
} from "lucide-react";
import { redirect } from "next/navigation";
import { api, type Schemas } from "@/api/client";
import { getPlayerShowcase } from "@/features/players/playerShowcase";
import { signedInPlayer } from "@/features/auth/signedInPlayer";
import { Avatar } from "@/ui/Avatar";
import { Badge } from "@/ui/Badge";
import { SteamIcon } from "@/ui/BrandIcons";
import { ButtonAnchor } from "@/ui/Button";
import { DividedList } from "@/ui/Divided";
import { Link } from "@/ui/Link";
import { EntryList } from "../EntryList";
import { ManagementHeader, ManagementSection } from "../ManagementSection";
import { ReadFailure } from "../ReadFailure";
import { InvalidateRuns } from "../runs/InvalidateRuns";
import { InvalidationItem } from "../runs/InvalidationItem";
import { readAsStaff, type StaffRead } from "../staffApi";
import { BanItem } from "./BanItem";
import { BanPlayer } from "./BanPlayer";
import { DetectionList } from "./DetectionList";
import { ManageBadges } from "./ManageBadges";
import { PrivilegeEditor } from "./PrivilegeEditor";
import { getStaffPlayer } from "./staffPlayer";

export async function ManagePlayer({ steamid }: { steamid: string }) {
  const me = await signedInPlayer();
  const mayInvalidate = me?.privileges.includes("invalidate_runs") ?? false;
  const mayReview = me?.privileges.includes("review_anticheat") ?? false;
  const mayAwardBadges = me?.privileges.includes("manage_privileges") ?? false;
  const [result, log, invalidations, detections, showcase] = await Promise.all([
    getStaffPlayer(steamid),
    readAsStaff((headers) =>
      api.GET("/v1/staff/players/{player}/log", {
        params: { path: { player: steamid } },
        headers,
      }),
    ),
    mayInvalidate
      ? readAsStaff((headers) =>
          api.GET("/v1/staff/invalidations", {
            params: { query: { player: steamid } },
            headers,
          }),
        )
      : undefined,
    mayReview
      ? readAsStaff((headers) =>
          api.GET("/v1/staff/players/{player}/detections", {
            params: { path: { player: steamid } },
            headers,
          }),
        )
      : undefined,
    mayAwardBadges ? getPlayerShowcase(steamid) : undefined,
  ]);
  if (!("data" in result)) return <ReadFailure failure={result} />;
  if (result.data.player.steamid64 !== steamid) {
    redirect(`/players/${result.data.player.steamid64}/manage`);
  }
  return (
    <PlayerManagement
      data={result.data}
      log={log}
      invalidations={invalidations}
      detections={detections}
      badges={showcase?.badges}
      mayAwardBadges={mayAwardBadges}
      mayInvalidate={mayInvalidate}
      own={me?.steamid64 === steamid}
    />
  );
}

export function PlayerManagement({
  data,
  log,
  invalidations,
  detections,
  badges,
  mayAwardBadges = false,
  mayInvalidate,
  own = false,
}: {
  data: Schemas["StaffPlayer"];
  log: StaffRead<Schemas["LogEntries"]>;
  invalidations?: StaffRead<Schemas["Invalidations"]>;
  detections?: StaffRead<Schemas["Detections"]>;
  badges?: Schemas["ProfileBadge"][];
  mayAwardBadges?: boolean;
  mayInvalidate: boolean;
  own?: boolean;
}) {
  const { player, bans, privileges, valid_runs, invalidated_runs, seen } = data;
  const active = bans?.filter((ban) => ban.active).length ?? 0;
  const holding =
    invalidations && "data" in invalidations
      ? invalidations.data.invalidations.filter(
          (entry) => entry.still_invalid > 0,
        )
      : [];

  return (
    <div className="@container flex flex-col gap-4">
      <ManagementHeader
        title="Player management"
        identity={
          <>
            <Link
              href={`/players/${player.steamid64}`}
              className="text-text hover:text-accent flex min-w-0 items-center gap-2 font-semibold transition-colors duration-(--duration-fast)"
            >
              <Avatar
                name={player.name}
                src={player.avatar_url ?? undefined}
                size="md"
              />
              <span className="min-w-0 wrap-anywhere">{player.name}</span>
            </Link>
            <code className="font-mono text-xs">{player.steamid64}</code>
          </>
        }
        status={
          <>
            <ButtonAnchor
              href={`https://steamcommunity.com/profiles/${player.steamid64}`}
              size="sm"
              target="_blank"
              rel="noreferrer"
            >
              <SteamIcon aria-hidden /> Steam profile
            </ButtonAnchor>
            {!seen && <Badge tone="neutral">Unseen player</Badge>}
            {active > 0 && (
              <Badge tone="danger">
                {active} active {active === 1 ? "ban" : "bans"}
              </Badge>
            )}
          </>
        }
      />
      <div
        className={
          privileges || detections
            ? "grid gap-4 @4xl:grid-cols-2"
            : "grid gap-4"
        }
      >
        {bans && (
          <ManagementSection
            id="player-bans"
            icon={Ban}
            title="Bans"
            hint="Restrictions and reasons are visible to staff."
            action={
              !own && (
                <BanPlayer
                  player={player}
                  validRuns={mayInvalidate ? valid_runs : 0}
                />
              )
            }
          >
            {bans.length === 0 ? (
              <p className="text-text-muted text-sm">Never banned.</p>
            ) : (
              <DividedList>
                {bans.map((ban) => (
                  <BanItem key={ban.id} ban={ban} />
                ))}
              </DividedList>
            )}
          </ManagementSection>
        )}
        {privileges && (
          <ManagementSection
            id="player-privileges"
            icon={ShieldCheck}
            title="Privileges"
            hint="Changes apply immediately and appear in the staff log."
          >
            <PrivilegeEditor
              key={privileges.join()}
              player={player}
              held={privileges}
              own={own}
            />
          </ManagementSection>
        )}
        <ManagementSection
          id="player-runs"
          icon={Timer}
          title="Runs"
          hint="Leaderboard eligibility and restorations."
          action={
            mayInvalidate &&
            valid_runs > 0 && <InvalidateRuns player={player} />
          }
        >
          <dl className="border-border bg-bg divide-border grid grid-cols-2 divide-x rounded-lg border">
            <div className="flex flex-col-reverse gap-1 px-4 py-3">
              <dt className="text-text-muted text-xs">Valid runs</dt>
              <dd className="text-xl font-bold tabular-nums">
                {valid_runs.toLocaleString("en")}
              </dd>
            </div>
            <div className="flex flex-col-reverse gap-1 px-4 py-3">
              <dt className="text-text-muted text-xs">Invalidated runs</dt>
              <dd className="text-xl font-bold tabular-nums">
                {invalidated_runs.toLocaleString("en")}
              </dd>
            </div>
          </dl>
          {invalidations && !("data" in invalidations) && (
            <ReadFailure failure={invalidations} />
          )}
          {holding.length > 0 && (
            <DividedList>
              {holding.map((entry) => (
                <InvalidationItem
                  key={entry.id}
                  entry={entry}
                  canRestore={mayInvalidate}
                />
              ))}
            </DividedList>
          )}
        </ManagementSection>
        {detections && (
          <ManagementSection
            id="player-detections"
            icon={Activity}
            title="Anti-cheat"
            hint="Private reports from keyed servers, newest first."
          >
            {"data" in detections ? (
              <DetectionList
                key={detections.data.detections[0]?.id ?? 0}
                player={player}
                first={detections.data}
              />
            ) : (
              <ReadFailure failure={detections} />
            )}
          </ManagementSection>
        )}
      </div>
      {mayAwardBadges && (
        <ManagementSection
          id="player-badges"
          icon={Award}
          title="Profile badges"
          hint="Award a custom badge, star, medal or trophy on this player's profile."
        >
          {badges ? (
            <ManageBadges player={player} badges={badges} />
          ) : (
            <p className="text-text-muted text-sm">
              Profile badges couldn&apos;t be loaded.
            </p>
          )}
        </ManagementSection>
      )}
      <ManagementSection
        id="player-log"
        icon={History}
        title="Staff log"
        hint="Actions on this player, their runs and their posts."
      >
        {"data" in log ? (
          <EntryList
            key={log.data.entries[0]?.id ?? 0}
            about={{ player: player.steamid64 }}
            first={log.data}
            empty="No staff action has been taken on this player."
          />
        ) : (
          <ReadFailure failure={log} />
        )}
      </ManagementSection>
    </div>
  );
}
