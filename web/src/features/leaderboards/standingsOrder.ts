// Reorder a complete board while keeping each player's official points rank.
import type { Schemas } from "@/api/client";
import type { BoardSort, SortColumn } from "./boardRoute";

export type Standing = Omit<Schemas["ListedStanding"], "rank"> & {
  rank: number | null;
};
const names = new Intl.Collator("en", { sensitivity: "base", numeric: true });
const metrics: Record<
  Exclude<SortColumn, "player">,
  (standing: Standing) => number | null | undefined
> = {
  rank: (standing) => standing.rank,
  points: (standing) => standing.points,
  finished: (standing) => standing.completed,
  completion: (standing) => standing.completed,
  records: (standing) => standing.world_records,
  "bonus-records": (standing) => standing.world_records,
};

export function orderStandings(
  standings: Standing[],
  sort: BoardSort,
): Standing[] {
  const direction = sort.direction === "asc" ? 1 : -1;
  const measure = sort.column === "player" ? null : metrics[sort.column];
  return standings.toSorted((left, right) => {
    if (!measure) {
      return direction * names.compare(left.player.name, right.player.name);
    }
    const a = measure(left);
    const b = measure(right);
    if (a == null) return b == null ? 0 : 1;
    if (b == null) return -1;
    // Stable sorting preserves the API's points order for equal values.
    return direction * (a - b);
  });
}
