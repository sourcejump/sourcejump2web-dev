import { api, type Schemas } from "@/api/client";
import type { paths } from "@/api/schema";

const PAGE_SIZE = 25;
const MAX_BATCH = 100;
type Query = Omit<
  NonNullable<paths["/v1/runs"]["get"]["parameters"]["query"]>,
  "limit" | "offset" | "cursor"
>;

export function recentRunsPageNumber(value: string | undefined) {
  const page = Number(value);
  return Number.isSafeInteger(page) &&
    page > 0 &&
    page <= Math.floor(Number.MAX_SAFE_INTEGER / PAGE_SIZE)
    ? page
    : 1;
}

export async function loadRecentRuns(query: Query, page: number) {
  const offset = (page - 1) * PAGE_SIZE;
  const { data: first } = await api.GET("/v1/runs", {
    params: {
      query: { ...query, limit: PAGE_SIZE, offset: offset || undefined },
    },
  });
  if (!first || !offset || first.offset === offset) return first;

  // Older APIs only support cursors. Keep the total from the first response.
  let remaining = offset;
  let result: Schemas["RecentRuns"] = first;
  while (remaining >= result.runs.length) {
    if (
      (first.total != null && offset >= first.total) ||
      !result.next_cursor ||
      !result.runs.length
    ) {
      return { ...first, runs: [], next_cursor: null };
    }
    remaining -= result.runs.length;
    const { data } = await api.GET("/v1/runs", {
      params: {
        query: {
          ...query,
          limit: Math.min(MAX_BATCH, remaining + PAGE_SIZE),
          cursor: result.next_cursor,
        },
      },
    });
    if (!data) return undefined;
    result = data;
  }
  return { ...result, runs: result.runs.slice(remaining), total: first.total };
}

export function recentRunsPageCount(total: number | null | undefined) {
  return Math.ceil((total ?? 0) / PAGE_SIZE);
}

export async function withCurrentRecords(runs: Schemas["RecentRun"][]) {
  const boards = new Map<
    string,
    Promise<Schemas["LeaderboardEntry"] | undefined>
  >();
  return Promise.all(
    runs.map(async (run) => {
      if (run.current_record_id !== undefined) return run;

      // The beta API still provides current record information through the map board.
      const key = JSON.stringify([run.map, run.style, run.track]);
      let board = boards.get(key);
      if (!board) {
        board = api
          .GET("/v1/maps/{map}/leaderboard", {
            params: {
              path: { map: run.map },
              query: { style: run.style, track: run.track, limit: 1 },
            },
          })
          .then(({ data }) => data?.entries[0])
          .catch(() => undefined);
        boards.set(key, board);
      }
      const record = await board;
      if (!record) return run;
      return {
        ...run,
        current_record_id: record.run_id,
        current_record_time: record.time,
      };
    }),
  );
}
