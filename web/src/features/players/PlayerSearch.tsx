// The Players page's search and results: players matching a name or SteamID, or recently active players. Staff
// who hold manage_bans also get a Banned tab, and staff who act on players can open a SteamID nobody has seen.
import { signedInPlayer } from "@/features/auth/signedInPlayer";
import { currentStyles } from "@/features/ruleset/styles";
import { LiveSearch } from "@/features/site/LiveSearch";
import { BannedPlayers } from "@/features/staff/players/BannedPlayers";
import { ButtonLink } from "@/ui/Button";
import { Card } from "@/ui/Card";
import { Link } from "@/ui/Link";
import { LinkTabs } from "@/ui/LinkTabs";
import { Pager } from "@/ui/Pager";
import { managesPlayers } from "./PlayerHeader";
import { PlayerList } from "./PlayerList";
import {
  loadPlayersPage,
  playersHref,
  playersPageNumber,
  PLAYERS_PER_PAGE,
} from "./playerPages";
import { STEAMID } from "./steamId";
import { withLatestRunLeads } from "./latestRunLeads";

export async function PlayerSearch({
  q,
  banned,
  page,
}: {
  q: string;
  /** The Banned tab, for staff who hold manage_bans. */
  banned: boolean;
  page: string | undefined;
}) {
  const search = q.trim();
  const selectedPage = playersPageNumber(page);
  const [result, me, styles] = await Promise.all([
    loadPlayersPage(search, selectedPage).catch(() => undefined),
    signedInPlayer(),
    currentStyles(),
  ]);
  const seesBans = me?.privileges.includes("manage_bans") ?? false;
  const showBans = banned && seesBans && !search;
  const list = result?.data;
  const recentOnly = result && "recentOnly" in result && result.recentOnly;
  const pageCount = Math.ceil((list?.total ?? 0) / PLAYERS_PER_PAGE);

  return (
    <section
      aria-label="Player directory"
      className="border-border bg-surface @container min-w-0 rounded-xl border"
    >
      <div className="border-border flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center sm:justify-between">
        <LiveSearch
          action="/players"
          q={search}
          placeholder="Name or SteamID"
        />

        {!search && seesBans ? (
          <LinkTabs
            label="Players"
            tabs={[
              {
                href: "/players",
                label: "Recently active",
                current: !showBans,
              },
              {
                href: "/players?view=banned",
                label: "Banned",
                current: showBans,
              },
            ]}
          />
        ) : (
          <span
            className={
              recentOnly
                ? "text-text-muted text-xs"
                : "text-text-muted hidden text-xs sm:inline"
            }
          >
            {recentOnly
              ? "Recently active matches"
              : search
                ? "Search results"
                : "Recently active"}
          </span>
        )}
      </div>
      {showBans ? (
        <div className="flex flex-col gap-3 p-3">
          <BannedPlayers />
        </div>
      ) : !result ? (
        <p className="text-text-muted p-4 text-sm">
          Players couldn&apos;t be loaded. Try again in a moment.
        </p>
      ) : !list ? (
        <p className="text-text-muted p-4 text-sm">
          {result.error?.error ?? "That search didn't work."}
        </p>
      ) : selectedPage > Math.max(1, pageCount) ||
        (!list.players.length && selectedPage > 1) ? (
        <p className="text-text-muted flex flex-wrap items-center gap-2 p-4 text-sm">
          No players on this page.
          <Link
            href={playersHref(search, 1)}
            className="text-accent hover:underline"
          >
            Back to page 1
          </Link>
        </p>
      ) : list.players.length === 0 ? (
        <Card className="text-text-muted m-3 flex flex-col items-start gap-3">
          {search
            ? recentOnly
              ? "No recently active players match."
              : "No player has that name or SteamID."
            : "Nobody has finished a run in the last 30 days."}
          {STEAMID.test(search) && managesPlayers(me?.privileges) && (
            <ButtonLink
              href={`/players/${encodeURIComponent(search)}/manage`}
              size="sm"
            >
              Manage {search} anyway
            </ButtonLink>
          )}
        </Card>
      ) : (
        <>
          <PlayerList
            list={await withLatestRunLeads(list)}
            styleNames={Object.fromEntries(
              styles.keys.map((key) => [key, styles.name(key)]),
            )}
          />
          {pageCount > 1 && (
            <div className="border-border border-t px-3 py-2">
              <Pager
                page={selectedPage}
                pageCount={pageCount}
                total={list.total}
                noun="players"
                href={(page) => playersHref(search, page)}
              />
            </div>
          )}
        </>
      )}
    </section>
  );
}
