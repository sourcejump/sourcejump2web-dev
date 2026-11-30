// Compatibility and page boundaries for leaderboard URLs.
import { describe, expect, it } from "vitest";
import {
  leaderboardHref,
  leaderboardRequest,
  pageNumber,
  standingsChunk,
} from "./boardRoute";

describe("leaderboard URLs", () => {
  it("keeps points as the default and drops the first page from links", () => {
    expect(leaderboardRequest({})).toMatchObject({
      ranking: "points",
      page: 1,
      hadOldPaging: false,
    });
    expect(leaderboardHref({}, "points", 1)).toBe("/leaderboards");
  });

  it("keeps the first player from the old 20-row overview on the new page", () => {
    const { filters, ranking, page, hadOldPaging } = leaderboardRequest({
      completed_page: "4",
      style: "scroll",
      track: "bonuses",
    });
    expect(hadOldPaging).toBe(true);
    expect(leaderboardHref(filters, ranking, page)).toBe(
      "/leaderboards?rank=completed&style=scroll&track=bonuses&page=5",
    );
    expect(
      leaderboardRequest({ points_page: "4", completed_page: "2" }),
    ).toMatchObject({
      ranking: "points",
      page: 5,
    });
  });

  it("preserves an explicit page and drops invalid page numbers", () => {
    expect(
      leaderboardRequest({ page: "4", points_page: "6", rank: "completed" }),
    ).toMatchObject({
      ranking: "completed",
      page: 4,
    });
    for (const input of [
      "0",
      "-1",
      "Infinity",
      "NaN",
      "9999999999999999999",
      undefined,
    ]) {
      expect(pageNumber(input)).toBe(1);
    }
    expect(standingsChunk(4)).toBe(0);
    expect(standingsChunk(5)).toBe(1);
  });
});
