// Small shared helpers for the home page designs: number formats, links and orderings.
import type { Schemas } from "@/api/client";
import type { HomeData } from "./homeData";

export type RecentRun = Schemas["RecentRun"];
export type ListedServer = Schemas["ListedServer"];
export type MapSummary = Schemas["MapSummary"];
export type TopPlayer = NonNullable<HomeData["ranking"]>["top_players"][number];

export const number = new Intl.NumberFormat("en");
export const compact = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});

/** The map's board for the style and track the run was on. */
export function runMapHref(run: Pick<RecentRun, "map" | "style" | "track">) {
  return `/maps/${run.map}?style=${run.style}${run.track > 0 ? `&track=${run.track}` : ""}`;
}

export function connectHref(server: Pick<ListedServer, "ip" | "port">) {
  return `steam://connect/${server.ip}:${server.port}`;
}

/** The newest run per map, newest first: a map whose record keeps falling shows once. */
export function latestPerMap(runs: RecentRun[], count: number) {
  const seen = new Set<string>();
  const latest: RecentRun[] = [];
  for (const run of runs) {
    if (seen.has(run.map)) continue;
    seen.add(run.map);
    latest.push(run);
    if (latest.length === count) break;
  }
  return latest;
}

/** Online servers first, busiest first. */
export function byActivity(servers: ListedServer[]) {
  return [...servers].sort(
    (a, b) => Number(b.online) - Number(a.online) || b.players - a.players,
  );
}

export function youtubeWatchUrl(id: string) {
  return `https://www.youtube.com/watch?v=${id}`;
}
