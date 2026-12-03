import { api, type Schemas } from "@/api/client";

export async function recordRunnerUp(
  run: Schemas["RunDetail"] | Schemas["LegacyRunDetail"],
) {
  const modern = "style" in run;
  const record = modern ? run.world_record_time : run.record_time;
  if (run.time !== record || (modern && run.rank !== 1)) return undefined;

  const result = await api
    .GET("/v1/maps/{map}/leaderboard", {
      params: {
        path: { map: run.map },
        query: modern
          ? { style: run.style, track: run.track, limit: 2 }
          : { style: "normal", view: "legacy", limit: 2 },
      },
    })
    .catch(() => undefined);
  const [first, second] = result?.data?.entries ?? [];
  return first?.time === run.time ? second?.time : undefined;
}
