// Sorting preserves the API's ranks and tie order.
import type { Schemas } from "@/api/client";
import { formatDate, formatSince } from "../runs/time";

type Entry = Schemas["LeaderboardEntry"];
export const mapBoardColumns = [
  "rank",
  "player",
  "time",
  "gap",
  "jumps",
  "strafes",
  "sync",
  "date",
] as const;
export type MapBoardColumn = (typeof mapBoardColumns)[number];
export type MapBoardOrder = {
  column: MapBoardColumn;
  direction: "asc" | "desc";
};

export function mapBoardOrder(
  column: string | null,
  direction: string | null,
): MapBoardOrder | null {
  const knownColumn = mapBoardColumns.find((value) => value === column);
  if (!knownColumn || (direction !== "asc" && direction !== "desc"))
    return null;
  return { column: knownColumn, direction };
}

export function nextMapBoardOrder(
  current: MapBoardOrder | null,
  column: MapBoardColumn,
): MapBoardOrder | null {
  const initial = column === "date" || column === "sync" ? "desc" : "asc";
  if (current?.column !== column) return { column, direction: initial };
  if (current.direction === initial) {
    return { column, direction: initial === "asc" ? "desc" : "asc" };
  }
  return null;
}

export function apiTimeOrder(order: MapBoardOrder | null) {
  return (
    order === null ||
    (order.direction === "asc" &&
      ["rank", "time", "gap"].includes(order.column))
  );
}

const names = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

export function orderMapBoard(entries: Entry[], order: MapBoardOrder | null) {
  if (order === null || apiTimeOrder(order)) return entries;
  const { column, direction } = order;
  const sign = direction === "asc" ? 1 : -1;
  return entries.toSorted((a, b) => {
    switch (column) {
      case "player":
        return sign * names.compare(a.player.name, b.player.name);
      case "date":
        if (a.finished_at == null || b.finished_at == null)
          return Number(a.finished_at == null) - Number(b.finished_at == null);
        return sign * (Date.parse(a.finished_at) - Date.parse(b.finished_at));
      case "gap":
        return sign * (a.time - b.time);
      default:
        return sign * (a[column] - b[column]);
    }
  });
}

export function mapFinishDate(iso: string, now: Date) {
  const age = now.getTime() - Date.parse(iso);
  return age >= 0 && age < 7 * 86_400_000
    ? formatSince(iso, now)
    : formatDate(iso);
}
