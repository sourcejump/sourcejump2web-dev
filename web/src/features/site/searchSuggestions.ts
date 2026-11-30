import { api } from "@/api/client";
import {
  byActivity,
  latestPerMap,
  number,
  runMapHref,
} from "@/features/home/homeFormat";
import { formatSince, formatTime } from "@/features/runs/time";

export async function loadSearchSuggestions() {
  const [ranking, records, servers] = await Promise.all([
    api
      .GET("/v1/leaderboards", { params: { query: { limit: 3 } } })
      .catch(() => undefined),
    api
      .GET("/v1/runs", { params: { query: { records: true, limit: 30 } } })
      .catch(() => undefined),
    api.GET("/v1/servers").catch(() => undefined),
  ]);
  const now = new Date();
  return [
    {
      label: "Top players",
      rows: (ranking?.data?.top_players ?? []).map(
        ({ player, rank, points }) => ({
          href: `/players/${player.steamid64}`,
          name: player.name,
          country: player.country_code,
          detail: `#${rank} · ${number.format(points)} pts`,
        }),
      ),
    },
    {
      label: "Recently beaten maps",
      rows: latestPerMap(records?.data?.runs ?? [], 3).map((run) => ({
        href: runMapHref(run),
        name: run.map,
        country: undefined,
        detail: `${formatTime(run.time)} · ${formatSince(run.finished_at, now)}`,
      })),
    },
    {
      label: "Busiest servers",
      rows: byActivity(servers?.data?.servers ?? [])
        .filter((server) => server.online && server.players > 0)
        .slice(0, 3)
        .map((server) => ({
          href: "/servers",
          name: server.hostname,
          country: server.country_code,
          detail: `${server.map} · ${server.players}/${server.max_slots}`,
        })),
    },
  ].filter(({ rows }) => rows.length > 0);
}
