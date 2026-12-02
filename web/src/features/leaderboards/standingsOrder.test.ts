// Column sort semantics, including stable ranks and unavailable record counts.
import { expect, it } from "vitest";
import type { Schemas } from "@/api/client";
import type { SortColumn } from "./boardRoute";
import { orderStandings } from "./standingsOrder";

const rows: Schemas["ListedStanding"][] = [
  {
    rank: 1,
    points: 90,
    completed: 3,
    world_records: null,
    player: { name: "Zulu", steamid64: "1" },
  },
  {
    rank: 2,
    points: 80,
    completed: 5,
    world_records: 0,
    player: { name: "runner 10", steamid64: "2" },
  },
  {
    rank: 2,
    points: 80,
    completed: 8,
    world_records: 7,
    player: { name: "Runner 2", steamid64: "3" },
  },
];

it.each<[SortColumn, string[], string[]]>([
  ["rank", ["1", "2", "3"], ["2", "3", "1"]],
  ["player", ["3", "2", "1"], ["1", "2", "3"]],
  ["points", ["2", "3", "1"], ["1", "2", "3"]],
  ["finished", ["1", "2", "3"], ["3", "2", "1"]],
  ["completion", ["1", "2", "3"], ["3", "2", "1"]],
  ["records", ["2", "3", "1"], ["3", "2", "1"]],
  ["bonus-records", ["2", "3", "1"], ["3", "2", "1"]],
])(
  "orders %s in both directions without changing rank",
  (column, ascending, descending) => {
    const ids = (direction: "asc" | "desc") =>
      orderStandings(rows, { column, direction }).map(
        (entry) => entry.player.steamid64,
      );
    expect(ids("asc")).toEqual(ascending);
    expect(ids("desc")).toEqual(descending);
    expect(rows.map((row) => row.rank)).toEqual([1, 2, 2]);
  },
);
