// Alternate ordering must see every API page before taking a slice.
import { beforeEach, expect, it, vi } from "vitest";
import type { Schemas } from "@/api/client";
import { DEFAULT_SORT } from "./boardRoute";
import { loadStandings, type StandingsQuery } from "./standingsData";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("next/cache", () => ({ cacheLife: vi.fn() }));
vi.mock("@/api/client", () => ({ api: { GET: get } }));

const query = {
  style: "normal",
  track: "main",
  view: "current",
} satisfies StandingsQuery;
const rows: Schemas["ListedStanding"][] = Array.from(
  { length: 110 },
  (_, i) => ({
    rank: i + 1,
    points: 110 - i,
    completed: i,
    player: { name: `Player ${i + 1}`, steamid64: String(i + 1) },
  }),
);

beforeEach(() => {
  get.mockReset();
  get.mockImplementation(async (_path, { params }) => {
    const { limit, offset } = params.query;
    return {
      data: {
        total: rows.length,
        out_of: rows.length,
        standings: rows.slice(offset, offset + limit),
      },
    };
  });
});

it("only requests the desired chunk for default points order", async () => {
  const board = await loadStandings(query, DEFAULT_SORT, 1);
  expect(get).toHaveBeenCalledTimes(2);
  expect(
    get.mock.calls.map(([, { params }]) => [
      params.path.ranking,
      params.query.limit,
    ]),
  ).toEqual([
    ["points", 60],
    ["completed", 1],
  ]);
  expect(board.standings[0]?.rank).toBe(61);
});

it("finds the global leader in the last API page before paginating the sorted result", async () => {
  const board = await loadStandings(
    query,
    { column: "finished", direction: "desc" },
    0,
  );
  expect(get).toHaveBeenCalledTimes(3);
  expect(board.standings[0]?.rank).toBe(110);
  expect(board.standings).toHaveLength(60);
});

it("rejects incomplete snapshots rather than serving a partially sorted board", async () => {
  get.mockResolvedValue({
    data: { total: 110, out_of: 110, standings: rows.slice(0, 100) },
  });
  await expect(
    loadStandings(query, { column: "player", direction: "asc" }, 0),
  ).rejects.toThrow("Standings changed while loading");
  expect(get).toHaveBeenCalledTimes(5);
});

it("keeps unranked finishers alongside the ranked players in every order", async () => {
  const [highest, second, third] = rows;
  const finished = [
    { ...third!, points: 0, rank: 1, completed: 10 },
    { ...second!, rank: 2 },
    { ...highest!, rank: 3 },
  ];
  get.mockImplementation(async (_path, { params }) => {
    const standings =
      params.path.ranking === "points" ? [highest, second] : finished;
    return {
      data: {
        total: standings.length,
        out_of: 10,
        standings: standings.slice(0, params.query.limit),
      },
    };
  });
  const defaultBoard = await loadStandings(query, DEFAULT_SORT, 0);
  expect(defaultBoard.apiPaging).toBe(false);
  expect(defaultBoard.standings.map((row) => row.rank)).toEqual([1, 2, null]);
  const completed = await loadStandings(
    query,
    { column: "finished", direction: "desc" },
    0,
  );
  expect(completed.standings.map((row) => row.rank)).toEqual([null, 2, 1]);
  expect(completed.total).toBe(3);
});

it("keeps finishers visible before any points are ranked", async () => {
  const finished = rows.slice(0, 3).map((row) => ({ ...row, points: 0 }));
  get.mockImplementation(async (_path, { params }) => {
    const standings = params.path.ranking === "points" ? [] : finished;
    return {
      data: {
        total: standings.length,
        out_of: 10,
        standings: standings.slice(0, params.query.limit),
      },
    };
  });
  const board = await loadStandings(
    query,
    { column: "finished", direction: "desc" },
    0,
  );
  expect(board.ranked).toBe(false);
  expect(board.standings.map((row) => [row.rank, row.completed])).toEqual([
    [null, 2],
    [null, 1],
    [null, 0],
  ]);
});

it("refreshes divergent snapshots before assigning an unranked marker", async () => {
  const latest = rows.slice(0, 3);
  let pointsReads = 0;
  get.mockImplementation(async (_path, { params }) => {
    const standings =
      params.path.ranking === "points" && pointsReads++ === 0
        ? latest.slice(0, 2)
        : latest;
    return {
      data: {
        total: standings.length,
        out_of: 10,
        standings: standings.slice(0, params.query.limit),
      },
    };
  });
  const finished = await loadStandings(
    query,
    { column: "finished", direction: "desc" },
    0,
  );
  expect(finished.standings.map((row) => row.rank)).toEqual([3, 2, 1]);
  expect(pointsReads).toBe(2);
});
