import { describe, expect, it } from "vitest";
import {
  defaultPlayerBestOrder,
  nextPlayerBestOrder,
  orderPlayerBests,
  type PlayerBest,
} from "./playerBestOrder";

const bests: PlayerBest[] = [
  {
    map: "bhop_10",
    track: 0,
    style: "normal",
    rank: 2,
    runs: 5,
    time: 12,
    finished_at: "2026-12-01T10:00:00Z",
  },
  {
    map: "bhop_2",
    track: 1,
    style: "autosync",
    rank: null,
    runs: 1,
    time: 5,
    finished_at: null,
  },
  {
    map: "bhop_2",
    track: 0,
    style: "normal",
    rank: 1,
    runs: 3,
    time: 10,
    finished_at: "2026-12-03T10:00:00Z",
  },
];

describe("personal best ordering", () => {
  it("cycles a header through its initial direction, reverse, and best place", () => {
    const ascending = { column: "time", direction: "asc" } as const;
    const descending = { column: "time", direction: "desc" } as const;
    expect(nextPlayerBestOrder(defaultPlayerBestOrder, "time")).toEqual(
      ascending,
    );
    expect(nextPlayerBestOrder(ascending, "time")).toEqual(descending);
    expect(nextPlayerBestOrder(descending, "time")).toEqual(
      defaultPlayerBestOrder,
    );
    expect(nextPlayerBestOrder(defaultPlayerBestOrder, "date")).toEqual({
      column: "date",
      direction: "desc",
    });
  });

  it("sorts by the chosen field without changing the source order", () => {
    expect(
      orderPlayerBests(
        bests,
        { column: "map", direction: "asc" },
        (key) => key,
      ).map((pb) => `${pb.map}:${pb.track}`),
    ).toEqual(["bhop_2:0", "bhop_2:1", "bhop_10:0"]);
    expect(
      orderPlayerBests(
        bests,
        { column: "time", direction: "asc" },
        (key) => key,
      ).map((pb) => pb.time),
    ).toEqual([5, 10, 12]);
    expect(bests.map((pb) => pb.map)).toEqual(["bhop_10", "bhop_2", "bhop_2"]);
  });

  it("puts the best placement first by default and keeps unranked runs last", () => {
    expect(
      orderPlayerBests(bests, defaultPlayerBestOrder, (key) => key).map(
        (pb) => pb.rank,
      ),
    ).toEqual([1, 2, null]);
    const descending = nextPlayerBestOrder(defaultPlayerBestOrder, "place");
    expect(descending).toEqual({ column: "place", direction: "desc" });
    expect(nextPlayerBestOrder(descending, "place")).toEqual(
      defaultPlayerBestOrder,
    );
  });

  it("keeps missing placements and dates last in both directions", () => {
    expect(
      orderPlayerBests(
        bests,
        { column: "place", direction: "desc" },
        (key) => key,
      ).map((pb) => pb.rank),
    ).toEqual([2, 1, null]);
    expect(
      orderPlayerBests(
        bests,
        { column: "date", direction: "asc" },
        (key) => key,
      ).map((pb) => pb.map),
    ).toEqual(["bhop_10", "bhop_2", "bhop_2"]);
  });
});
