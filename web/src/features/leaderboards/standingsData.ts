// Page the API's points order directly and load a short-lived snapshot for other sorts.
import { cacheLife } from "next/cache";
import { api, type Schemas } from "@/api/client";
import { apiOrdered, type BoardSort, STANDINGS_CHUNK } from "./boardRoute";
import { orderStandings, type Standing } from "./standingsOrder";

export interface StandingsQuery {
  style?: string;
  track?: "main" | "bonuses";
  view: "legacy" | "current";
}

type Ranking = Schemas["Ranking"];

const SNAPSHOT_LIMIT = 100;
const PARALLEL_PAGES = 4;

async function loadPage(
  query: StandingsQuery,
  ranking: Ranking,
  limit: number,
  offset: number,
) {
  const result = await api.GET("/v1/leaderboards/{ranking}", {
    params: { path: { ranking }, query: { ...query, limit, offset } },
  });
  if (!result.data) throw new Error("Could not load standings");
  return result.data;
}

async function completeBoard(query: StandingsQuery, ranking: Ranking) {
  "use cache";
  cacheLife({ stale: 0, revalidate: 15, expire: 60 });
  return readCompleteBoard(query, ranking);
}

async function readCompleteBoard(query: StandingsQuery, ranking: Ranking) {
  // Offset paging can move while a result is submitted. Try a new read if rows repeat or disappear.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const first = await loadPage(query, ranking, SNAPSHOT_LIMIT, 0);
    const rows = [...first.standings];
    let stable = true;
    for (
      let offset = SNAPSHOT_LIMIT;
      offset < first.total;
      offset += PARALLEL_PAGES * SNAPSHOT_LIMIT
    ) {
      const offsets = Array.from(
        { length: PARALLEL_PAGES },
        (_, i) => offset + i * SNAPSHOT_LIMIT,
      ).filter((pageOffset) => pageOffset < first.total);
      const pages = await Promise.all(
        offsets.map((pageOffset) =>
          loadPage(query, ranking, SNAPSHOT_LIMIT, pageOffset),
        ),
      );
      if (
        pages.some(
          (page) => page.total !== first.total || page.out_of !== first.out_of,
        )
      ) {
        stable = false;
        break;
      }
      rows.push(...pages.flatMap((page) => page.standings));
    }
    if (
      stable &&
      rows.length === first.total &&
      new Set(rows.map((row) => row.player.steamid64)).size === first.total
    ) {
      return { ...first, standings: rows };
    }
  }
  throw new Error("Standings changed while loading");
}

async function completionCount(query: StandingsQuery) {
  "use cache";
  cacheLife({ stale: 0, revalidate: 15, expire: 60 });
  return (await loadPage(query, "completed", 1, 0)).total;
}

export async function loadStandings(
  query: StandingsQuery,
  sort: BoardSort,
  chunk: number,
  search?: string,
) {
  const offset = chunk * STANDINGS_CHUNK;
  const inApiOrder = apiOrdered(sort);
  const searching = Boolean(search);
  const [points, completedTotal] = await Promise.all([
    inApiOrder && !searching
      ? loadPage(query, "points", STANDINGS_CHUNK, offset)
      : completeBoard(query, "points"),
    completionCount(query).catch(() => undefined),
  ]);
  const hasUnranked =
    completedTotal !== undefined && completedTotal > points.total;
  if (inApiOrder && !hasUnranked && !searching) {
    return { ...points, apiPaging: true, ranked: points.total > 0 };
  }

  let ranked =
    inApiOrder && !searching ? await completeBoard(query, "points") : points;
  let rows: Standing[] = ranked.standings;
  let outOf = ranked.out_of;
  if (hasUnranked) {
    let completed = await completeBoard(query, "completed");
    let combined = combineStandings(ranked, completed);
    if (!combined) {
      // A submission can land between the separately cached rankings.
      [ranked, completed] = await Promise.all([
        readCompleteBoard(query, "points"),
        readCompleteBoard(query, "completed"),
      ]);
      combined = combineStandings(ranked, completed);
    }
    if (!combined) throw new Error("Rankings changed while loading");
    rows = combined;
    outOf = completed.out_of;
  }
  const ordered = inApiOrder ? rows : orderStandings(rows, sort);
  const normalizedSearch = search?.trim().toLocaleLowerCase();
  const filtered = normalizedSearch
    ? ordered.filter((row) =>
        `${row.player.name} ${row.player.steamid64}`
          .toLocaleLowerCase()
          .includes(normalizedSearch),
      )
    : ordered;
  return {
    ...ranked,
    out_of: outOf,
    total: filtered.length,
    standings: filtered.slice(offset, offset + STANDINGS_CHUNK),
    apiPaging: false,
    ranked: ranked.total > 0,
  };
}

function combineStandings(
  ranked: Schemas["LeaderboardList"],
  completed: Schemas["LeaderboardList"],
): Standing[] | null {
  const pointsIds = new Set(
    ranked.standings.map((row) => row.player.steamid64),
  );
  const completedIds = new Set(
    completed.standings.map((row) => row.player.steamid64),
  );
  const unranked = completed.standings.filter(
    (row) => !pointsIds.has(row.player.steamid64),
  );
  if (
    ranked.out_of !== completed.out_of ||
    ranked.standings.some((row) => !completedIds.has(row.player.steamid64)) ||
    unranked.some((row) => row.points > 0)
  )
    return null;

  // The completed ranking includes players without points, but its ranks belong to that metric.
  return [
    ...ranked.standings,
    ...unranked.map((row) => ({ ...row, rank: null })),
  ];
}
