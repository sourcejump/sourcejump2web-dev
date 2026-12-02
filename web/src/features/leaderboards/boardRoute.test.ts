// Compatibility, sort direction and paging for leaderboard URLs.
import { describe, expect, it } from "vitest";
import {
  apiOrdered,
  DEFAULT_SORT,
  leaderboardHref,
  leaderboardRequest,
  pageNumber,
  standingsChunk,
} from "./boardRoute";

describe("leaderboard URLs", () => {
  it("uses the API's descending points order by default and omits it from the URL", () => {
    expect(leaderboardRequest({})).toMatchObject({
      sort: DEFAULT_SORT,
      page: 1,
      redirectOldUrl: false,
    });
    expect(leaderboardHref({}, DEFAULT_SORT)).toBe("/leaderboards");
    expect(apiOrdered(DEFAULT_SORT)).toBe(true);
    expect(apiOrdered({ column: "rank", direction: "asc" })).toBe(true);
    expect(apiOrdered({ column: "points", direction: "asc" })).toBe(false);
  });

  it("translates earlier completion links and their 20-row pages", () => {
    const { filters, sort, page, redirectOldUrl } = leaderboardRequest({
      completed_page: "4",
      style: "scroll",
      track: "bonuses",
    });
    expect(redirectOldUrl).toBe(true);
    expect(leaderboardHref(filters, sort, page)).toBe(
      "/leaderboards?sort=finished&style=scroll&track=bonuses&page=5",
    );
    expect(
      leaderboardRequest({ page: "4", points_page: "6", rank: "completed" }),
    ).toMatchObject({
      sort: { column: "finished", direction: "desc" },
      page: 4,
    });
  });

  it("keeps valid sort state and rejects ambiguous or invalid parameters", () => {
    const request = leaderboardRequest({
      sort: "player",
      direction: "desc",
      page: "2",
    });
    expect(leaderboardHref(request.filters, request.sort, request.page)).toBe(
      "/leaderboards?sort=player&direction=desc&page=2",
    );
    expect(
      leaderboardRequest({ sort: ["rank", "player"], direction: "invalid" })
        .sort,
    ).toEqual(DEFAULT_SORT);
    for (const value of [
      "0",
      "-1",
      "Infinity",
      "NaN",
      "9999999999999999999",
      undefined,
    ]) {
      expect(pageNumber(value)).toBe(1);
    }
    expect(standingsChunk(4)).toBe(0);
    expect(standingsChunk(5)).toBe(1);
  });
});
