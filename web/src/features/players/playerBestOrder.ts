import type { Schemas } from "@/api/client";

export type PlayerBest = Pick<
  Schemas["PersonalBest"],
  "finished_at" | "map" | "rank" | "runs" | "style" | "time" | "track"
>;

export const playerBestColumns = [
  "place",
  "map",
  "style",
  "runs",
  "time",
  "date",
] as const;
export type PlayerBestColumn = (typeof playerBestColumns)[number];
export type PlayerBestOrder = {
  column: PlayerBestColumn;
  direction: "asc" | "desc";
};

export const defaultPlayerBestOrder: PlayerBestOrder = {
  column: "place",
  direction: "asc",
};

const initialDirection: Record<PlayerBestColumn, "asc" | "desc"> = {
  place: "asc",
  map: "asc",
  style: "asc",
  runs: "asc",
  time: "asc",
  date: "desc",
};
const names = new Intl.Collator("en", {
  numeric: true,
  sensitivity: "base",
});

export function nextPlayerBestOrder(
  current: PlayerBestOrder,
  column: PlayerBestColumn,
): PlayerBestOrder {
  const initial = initialDirection[column];
  if (current.column !== column) return { column, direction: initial };
  if (current.direction === initial) {
    return { column, direction: initial === "asc" ? "desc" : "asc" };
  }
  return defaultPlayerBestOrder;
}

export function orderPlayerBests<T extends PlayerBest>(
  entries: T[],
  order: PlayerBestOrder,
  styleName: (key: string) => string,
): T[] {
  const sign = order.direction === "asc" ? 1 : -1;
  return entries.toSorted((a, b) => {
    switch (order.column) {
      case "place":
        return compareNullable(
          a.rank,
          b.rank,
          sign,
          (left, right) => left - right,
        );
      case "map":
        return sign * names.compare(a.map, b.map) || a.track - b.track;
      case "style":
        return sign * names.compare(styleName(a.style), styleName(b.style));
      case "runs":
        return sign * (a.runs - b.runs);
      case "time":
        return sign * (a.time - b.time);
      case "date":
        return compareNullable(
          a.finished_at ? Date.parse(a.finished_at) : null,
          b.finished_at ? Date.parse(b.finished_at) : null,
          sign,
          (left, right) => left - right,
        );
    }
  });
}

function compareNullable<T>(
  left: T | null | undefined,
  right: T | null | undefined,
  sign: number,
  compare: (a: T, b: T) => number,
): number {
  if (left == null || right == null) {
    return left == null ? Number(right != null) : -1;
  }
  return sign * compare(left, right);
}
