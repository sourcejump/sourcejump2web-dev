import { api, type Schemas } from "@/api/client";
import { STEAMID } from "./steamId";

export const PLAYERS_PER_PAGE = 20;
const CHUNK = 100;

export function playersPageNumber(value: string | undefined) {
  const page = Number(value);
  return Number.isSafeInteger(page) &&
    page > 0 &&
    page <= Math.floor(Number.MAX_SAFE_INTEGER / PLAYERS_PER_PAGE)
    ? page
    : 1;
}

export function playersHref(q: string, page: number) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  return params.size ? `/players?${params}` : "/players";
}

export async function loadPlayersPage(q: string, page: number) {
  const offset = (page - 1) * PLAYERS_PER_PAGE;
  if (q) {
    const length = Array.from(q).length;
    if (!STEAMID.test(q) && length >= 3) {
      return loadNameMatches(q, offset);
    }
    const result = await api.GET("/v1/players", {
      params: {
        query: {
          q,
          limit: PLAYERS_PER_PAGE,
          cursor: offset ? String(offset) : undefined,
        },
      },
    });
    if (length === 1 && result.response.status === 422) {
      return loadNameMatches(q, offset, true);
    }
    return result;
  }

  // The active feed uses run IDs as cursors. Read it in API-sized chunks for numbered links.
  let remaining = offset;
  let cursor: string | undefined;
  for (;;) {
    const result = await api.GET("/v1/players", {
      params: {
        query: { limit: Math.min(CHUNK, remaining + PLAYERS_PER_PAGE), cursor },
      },
    });
    if (!result.data) return result;
    const { players, total, next_cursor } = result.data;
    if (offset >= total || remaining < players.length || !next_cursor) {
      return {
        ...result,
        data: {
          ...result.data,
          players:
            offset >= total
              ? []
              : players.slice(remaining, remaining + PLAYERS_PER_PAGE),
        },
      };
    }
    remaining -= players.length;
    cursor = next_cursor;
  }
}

async function loadNameMatches(q: string, offset: number, recentOnly = false) {
  const needle = q.toLowerCase();
  let cursor: string | undefined;
  const matches: Schemas["PlayerSummary"][] = [];
  for (;;) {
    const result = await api.GET("/v1/players", {
      params: {
        query: { q: recentOnly ? undefined : q, limit: CHUNK, cursor },
      },
    });
    if (!result.data) return result;
    const { players, next_cursor } = result.data;
    const exact = players.filter((player) =>
      player.name.toLowerCase().includes(needle),
    );
    matches.push(...exact);
    // Older APIs put near misses after all matches. The recent feed instead needs every page.
    if (!next_cursor || (!recentOnly && exact.length < players.length)) {
      return {
        ...result,
        recentOnly,
        data: {
          ...result.data,
          players: matches.slice(offset, offset + PLAYERS_PER_PAGE),
          total: matches.length,
        },
      };
    }
    cursor = next_cursor;
  }
}
