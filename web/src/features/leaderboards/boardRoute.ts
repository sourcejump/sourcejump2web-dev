// URLs and paging shared by the standings table and its older routes.
import type { Schemas } from "@/api/client";

export type Ranking = Schemas["Ranking"];
export const STANDINGS_PAGE_SIZE = 15;
export const STANDINGS_CHUNK = 60;

export interface BoardParams {
  style?: string;
  track?: string;
  view?: string;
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
  { style, track, view }: BoardParams,
  ranking: Ranking,
  page = 1,
): string {
  const query = new URLSearchParams();
  if (ranking === "completed") query.set("rank", ranking);
  if (style) query.set("style", style);
  if (track) query.set("track", track);
  if (view) query.set("view", view);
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
  };
  const oldPoints = single("points_page");
  const oldCompleted = single("completed_page");
  const rank = single("rank");
  const ranking: Ranking =
    rank === "completed" ||
    (rank === undefined &&
      oldPoints === undefined &&
      oldCompleted !== undefined)
      ? "completed"
      : "points";
  const hadOldPaging = oldPoints !== undefined || oldCompleted !== undefined;
  const oldPage = pageNumber(
    ranking === "completed" ? oldCompleted : oldPoints,
  );
  const requestedPage = single("page");
  // The previous overview showed 20 rows per board. Keep the first player from that page in view.
  const page =
    requestedPage !== undefined || !hadOldPaging
      ? pageNumber(requestedPage)
      : pageNumber(
          String(Math.floor(((oldPage - 1) * 20) / STANDINGS_PAGE_SIZE) + 1),
        );
  return { filters, ranking, page, hadOldPaging };
}
