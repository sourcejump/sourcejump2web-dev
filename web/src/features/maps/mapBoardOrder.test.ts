import { describe, expect, it } from "vitest";
import type { Schemas } from "@/api/client";
import {
  apiTimeOrder,
  mapBoardOrder,
  mapFinishDate,
  nextMapBoardOrder,
  orderMapBoard,
} from "./mapBoardOrder";

const entries: Schemas["LeaderboardEntry"][] = [
  {
    rank: 1,
    jumps: 10,
    name: "Runner 20",
    time: 9,
    finished_at: "2026-11-07T00:00:00Z",
  },
  {
    rank: 2,
    jumps: 8,
    name: "Runner 2",
    time: 10,
    finished_at: "2026-12-02T00:00:00Z",
  },
  { rank: 2, jumps: 8, name: "Runner 3", time: 10, finished_at: null },
].map(({ name, ...entry }, index) => ({
  ...entry,
  run_id: index + 1,
  player: { name, steamid64: String(index + 1) },
  strafes: 10,
  sync: 90,
  points: 0,
  legacy: false,
  has_replay: false,
}));

describe("map board ordering", () => {
  it("preserves the fastest-first order and ties until a different sort is requested", () => {
    expect(mapBoardOrder(null, null)).toBeNull();
    expect(mapBoardOrder("time", "asc")).toEqual({
      column: "time",
      direction: "asc",
    });
    expect(mapBoardOrder("time", "desc")).toEqual({
      column: "time",
      direction: "desc",
    });
    expect(mapBoardOrder("unknown", "desc")).toBeNull();
    expect(apiTimeOrder({ column: "gap", direction: "asc" })).toBe(true);
    expect(orderMapBoard(entries, null)).toBe(entries);
  });

  it("cycles a selected column through both directions and back to the default", () => {
    const ascending = { column: "jumps", direction: "asc" } as const;
    const descending = { column: "jumps", direction: "desc" } as const;
    expect(nextMapBoardOrder(null, "jumps")).toEqual(ascending);
    expect(nextMapBoardOrder(ascending, "jumps")).toEqual(descending);
    expect(nextMapBoardOrder(descending, "jumps")).toBeNull();
    expect(nextMapBoardOrder(null, "date")).toEqual({
      column: "date",
      direction: "desc",
    });
  });

  it("orders times, gaps, stats and player names without changing placements", () => {
    const ids = (
      column: "time" | "gap" | "jumps" | "player",
      direction: "asc" | "desc",
    ) =>
      orderMapBoard(entries, { column, direction }).map(
        (entry) => entry.run_id,
      );
    expect(ids("time", "desc")).toEqual([2, 3, 1]);
    expect(ids("gap", "desc")).toEqual([2, 3, 1]);
    expect(ids("jumps", "asc")).toEqual([2, 3, 1]);
    expect(ids("player", "asc")).toEqual([2, 3, 1]);
    expect(entries.map((entry) => entry.rank)).toEqual([1, 2, 2]);
  });

  it("keeps unknown finish dates last in both directions", () => {
    expect(
      orderMapBoard(entries, { column: "date", direction: "desc" }).map(
        (entry) => entry.run_id,
      ),
    ).toEqual([2, 1, 3]);
    expect(
      orderMapBoard(entries, { column: "date", direction: "asc" }).map(
        (entry) => entry.run_id,
      ),
    ).toEqual([1, 2, 3]);
  });
});

it("shows recent finishes relatively and keeps the year in older dates", () => {
  const now = new Date("2026-12-04T12:00:00Z");
  expect(mapFinishDate("2026-12-04T09:00:00Z", now)).toBe("3h ago");
  expect(mapFinishDate("2026-12-02T11:00:00Z", now)).toBe("2 days ago");
  expect(mapFinishDate("2026-11-27T12:00:00Z", now)).toBe("Nov 27, 2026");
  expect(mapFinishDate("2026-11-07T00:00:00Z", now)).toBe("Nov 7, 2026");
  expect(mapFinishDate("2026-12-05T00:00:00Z", now)).toBe("Dec 5, 2026");
});
