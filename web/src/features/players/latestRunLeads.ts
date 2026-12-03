import { api, type Schemas } from "@/api/client";

export async function withLatestRunLeads(list: Schemas["PlayerList"]) {
  const players = await Promise.all(
    list.players.map(async (player) => {
      const run = player.latest_run;
      if (!run?.world_record || run.runner_up_time !== undefined) return player;

      // Older APIs omit the runner-up time from the Players endpoint.
      const result = await api
        .GET("/v1/maps/{map}/leaderboard", {
          params: {
            path: { map: run.map },
            query: { style: run.style, track: run.track, limit: 2 },
          },
        })
        .catch(() => undefined);
      const [record, second] = result?.data?.entries ?? [];
      if (record?.run_id !== run.run_id || !second) return player;

      return {
        ...player,
        latest_run: { ...run, runner_up_time: second.time },
      };
    }),
  );

  return { ...list, players };
}
