// The home page: the latest video beside the busiest servers, the newest records beside the top players, and
// the newest maps.
import { connection } from "next/server";
import { channelVideos } from "@/features/youtube/channel";
import { classNames } from "@/ui/classNames";
import {
  bonusMapTiers,
  latestRecords,
  listedServers,
  newestMaps,
  topPlayers,
} from "./homeData";
import { latestPerMap, onlineByActivity } from "./homeFormat";
import { HomeBeginnerGuide } from "./HomeBeginnerGuide";
import { HomeLadder } from "./HomeLadder";
import { HomeMaps } from "./HomeMaps";
import { HomeRecords } from "./HomeRecords";
import { HomeServers } from "./HomeServers";
import { HomeTwitch } from "./HomeTwitch";
import { HomeVideo } from "./HomeVideo";

export async function Home() {
  // Read at request time, never while the site is built: the API isn't reachable then.
  await connection();
  const [videos, records, servers, maps, ranking] = await Promise.all([
    channelVideos(),
    latestRecords(),
    listedServers(),
    newestMaps(),
    topPlayers(),
  ]);
  const latest = records && latestPerMap(records.runs, 10);
  const mapTiers = latest ? await bonusMapTiers(latest) : {};
  const video = videos[0];
  const homeServers = onlineByActivity(servers ?? []).slice(0, 3);

  return (
    <div className="mx-auto flex w-full max-w-(--breakpoint-2xl) flex-col gap-6 px-4 py-5 lg:px-6 lg:py-6">
      <HomeBeginnerGuide />
      {/* One grid for both rows, so the video lines up with the records and the servers with the ladder. */}
      <div className="@4xl:grid-cols-main-aside grid gap-6">
        <div className="min-w-0 @4xl:col-start-1">
          <HomeVideo video={video} />
        </div>
        {homeServers.length > 0 && (
          <div
            className={classNames(
              "flex min-w-0 @4xl:col-start-2",
              homeServers.length < 3 && "@4xl:self-end",
            )}
          >
            <HomeServers servers={homeServers} />
          </div>
        )}
        <HomeTwitch />
        <HomeRecords
          runs={latest}
          mapTiers={mapTiers}
          tierCount={records?.tier_count}
          className="min-w-0 @4xl:col-start-1"
        />
        <HomeLadder
          players={ranking?.top_players}
          className="min-w-0 @4xl:col-start-2"
        />
      </div>

      {maps && maps.maps.length > 0 && <HomeMaps maps={maps} />}
    </div>
  );
}
