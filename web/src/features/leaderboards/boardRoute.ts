// Shareable sorting and paging for the standings table and its older routes.
export const STANDINGS_PAGE_SIZE = 15;
export const STANDINGS_CHUNK = 60;

const sortColumns = [
  "rank",
  "player",
  "points",
  "finished",
  "completion",
  "records",
  "bonus-records",
] as const;
export type SortColumn = (typeof sortColumns)[number];
export type SortDirection = "asc" | "desc";
export interface BoardSort {
  column: SortColumn;
  direction: SortDirection;
}

export const DEFAULT_SORT: BoardSort = { column: "points", direction: "desc" };

export interface BoardParams {
  style?: string;
  track?: string;
  view?: string;
  q?: string;
}

export function initialDirection(column: SortColumn): SortDirection {
  return column === "rank" || column === "player" ? "asc" : "desc";
}

export function apiOrdered(sort: BoardSort): boolean {
  return (
    (sort.column === "points" && sort.direction === "desc") ||
    (sort.column === "rank" && sort.direction === "asc")
  );
}

export function pageNumber(value: string | null | undefined): number {
  const page = Math.floor(Number(value));
  return Number.isSafeInteger(page) &&
    page > 0 &&
    page <= Math.floor(Number.MAX_SAFE_INTEGER / STANDINGS_PAGE_SIZE)
    ? page
    : 1;
}

export function standingsChunk(page: number): number {
  return Math.floor(((page - 1) * STANDINGS_PAGE_SIZE) / STANDINGS_CHUNK);
}

export function leaderboardHref(
  { style, track, view, q }: BoardParams,
  sort: BoardSort,
  page = 1,
): string {
  const query = new URLSearchParams();
  if (
    sort.column !== DEFAULT_SORT.column ||
    sort.direction !== DEFAULT_SORT.direction
  ) {
    query.set("sort", sort.column);
    if (sort.direction !== initialDirection(sort.column)) {
      query.set("direction", sort.direction);
    }
  }
  if (style) query.set("style", style);
  if (track) query.set("track", track);
  if (view) query.set("view", view);
  if (q) query.set("q", q);
  if (page > 1) query.set("page", String(page));
  return query.size ? `/leaderboards?${query}` : "/leaderboards";
}

export function leaderboardRequest(
  search: Record<string, string | string[] | undefined>,
) {
  const single = (key: string) => {
    const value = search[key];
    return typeof value === "string" ? value : undefined;
  };
  const filters = {
    style: single("style"),
    track: single("track"),
    view: single("view"),
    q: single("q")?.trim().slice(0, 80) || undefined,
  };
  const oldPoints = single("points_page");
  const oldCompleted = single("completed_page");
  const rank = single("rank");
  const hadOldPaging = oldPoints !== undefined || oldCompleted !== undefined;
  const oldCompletions =
    rank === "completed" ||
    (rank === undefined &&
      oldPoints === undefined &&
      oldCompleted !== undefined);
  const column =
    sortColumns.find((option) => option === single("sort")) ??
    (oldCompletions ? "finished" : DEFAULT_SORT.column);
  const direction = single("direction");
  const sort: BoardSort = {
    column,
    direction:
      direction === "asc" || direction === "desc"
        ? direction
        : initialDirection(column),
  };
  const oldPage = pageNumber(oldCompletions ? oldCompleted : oldPoints);
  const requestedPage = single("page");
  // The previous overview used 20 rows. Keep its first player on the new 15-row page.
  const page =
    requestedPage !== undefined || !hadOldPaging
      ? pageNumber(requestedPage)
      : pageNumber(
          String(Math.floor(((oldPage - 1) * 20) / STANDINGS_PAGE_SIZE) + 1),
        );
  return {
    filters,
    sort,
    page,
    redirectOldUrl: hadOldPaging || rank !== undefined,
  };
}
