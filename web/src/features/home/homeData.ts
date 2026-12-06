// The home page's reads. Each is deduplicated per request (React `cache`), so the header's online count and
// the home page share one server list. A failed read is `undefined`, and each section says so in place.
import { cache } from "react";
import { api } from "@/api/client";
import type { ChannelVideo } from "@/features/youtube/channel";

export const listedServers = cache(
  async () =>
    (await api.GET("/v1/servers").catch(() => undefined))?.data?.servers,
);

export const latestRecords = cache(
  async () =>
    (
      await api
        // A wide page, so ten different maps survive `latestPerMap` even when one map's record falls repeatedly.
        .GET("/v1/runs", { params: { query: { records: true, limit: 60 } } })
        .catch(() => undefined)
    )?.data,
);

export const newestMaps = cache(
  async () =>
    (
      await api
        .GET("/v1/maps", { params: { query: { sort: "newest", limit: 4 } } })
        .catch(() => undefined)
    )?.data,
);

export const topPlayers = cache(
  async () =>
    (
      await api
        .GET("/v1/leaderboards", { params: { query: { limit: 10 } } })
        .catch(() => undefined)
    )?.data,
);

export const monthRunTotals = cache(
  async () =>
    (
      await api
        .GET("/v1/daily-totals/runs", { params: { query: { range: "month" } } })
        .catch(() => undefined)
    )?.data,
);

/** Everything the home page reads, handed to whichever design candidate renders it. */
export interface HomeData {
  video: ChannelVideo | undefined;
  records: Awaited<ReturnType<typeof latestRecords>>;
  servers: Awaited<ReturnType<typeof listedServers>>;
  maps: Awaited<ReturnType<typeof newestMaps>>;
  ranking: Awaited<ReturnType<typeof topPlayers>>;
  totals: Awaited<ReturnType<typeof monthRunTotals>>;
}

/** Servers that answered the last poll, and the players on them. */
export async function onlineSummary() {
  const servers = await listedServers();
  if (!servers) return undefined;
  const online = servers.filter((server) => server.online);
  return {
    servers: online.length,
    players: online.reduce((total, server) => total + server.players, 0),
    load: online.map((server) => ({
      players: server.players,
      slots: server.max_slots,
    })),
  };
}
