// Header sorting, compatibility, layout and paging against the configured SourceJump API.
import { expect, test, type APIRequestContext } from "@playwright/test";
import type { Schemas } from "../src/api/client";

const numbers = new Intl.NumberFormat("en");
const percent = new Intl.NumberFormat("en", {
  style: "percent",
  maximumFractionDigits: 2,
});
type Standing = Schemas["ListedStanding"];

async function board(request: APIRequestContext, query = "") {
  const response = await request.get(`/v1/leaderboards/points${query}`);
  expect(response.ok()).toBe(true);
  return (await response.json()) as Schemas["LeaderboardList"];
}

async function allPoints(request: APIRequestContext) {
  const first = await board(request, "?limit=100");
  const rest = await Promise.all(
    Array.from(
      { length: Math.max(0, Math.ceil(first.total / 100) - 1) },
      (_, i) => board(request, `?limit=100&offset=${(i + 1) * 100}`),
    ),
  );
  return {
    ...first,
    standings: [...first.standings, ...rest.flatMap((page) => page.standings)],
  };
}

test("the compact table starts with highest points and shows track-specific records", async ({
  page,
  request,
}) => {
  const points = await board(request, "?limit=1");
  const first = points.standings[0]!;
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/leaderboards");
  const standings = page.getByRole("region", { name: "Standings" });
  const table = standings.getByRole("table");
  const row = table.getByRole("row").nth(1);
  await expect(table).toHaveCount(1);
  await expect
    .poll(() =>
      table
        .locator("..")
        .evaluate((element) => element.scrollWidth === element.clientWidth),
    )
    .toBe(true);
  await expect(
    table.getByRole("columnheader", { name: "Bonus records" }),
  ).toBeInViewport();
  await expect(standings.getByRole("button", { name: /Rank by/ })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("heading", { name: "Leaderboards", exact: true }),
  ).toHaveClass("sr-only");
  expect((await standings.boundingBox())!.width).toBeLessThanOrEqual(896);
  await expect(
    table.getByRole("columnheader", { name: "Points", exact: true }),
  ).toHaveAttribute("aria-sort", "descending");
  await expect(
    table.getByRole("columnheader", { name: "Maps finished" }),
  ).toHaveCSS("text-align", "center");
  await expect(row.getByRole("cell").nth(3)).toHaveCSS("text-align", "center");
  await expect(row.getByRole("cell")).toHaveText([
    String(first.rank),
    first.player.name,
    numbers.format(first.points),
    numbers.format(first.completed),
    points.out_of ? percent.format(first.completed / points.out_of) : "—",
    first.world_records == null ? "—" : numbers.format(first.world_records),
    "—",
  ]);

  const track = standings.getByRole("navigation", { name: "Track" });
  const style = standings.getByRole("button", { name: /^Style / });
  await expect(style).toHaveCSS("background-color", "rgb(9, 9, 11)");
  await expect(track).toHaveCSS("background-color", "rgb(9, 9, 11)");
  if (points.total > 15) {
    const next = await board(request, "?limit=1&offset=15");
    await standings.getByRole("link", { name: "Next page" }).click();
    await expect(page).toHaveURL(/\?page=2$/);
    await expect(row).toContainText(next.standings[0]!.player.name);
    await page.goBack();
    await expect(row).toContainText(first.player.name);
  }

  const bonuses = await board(request, "?track=bonuses&limit=1");
  const response = await request.get(
    "/v1/leaderboards/completed?track=bonuses&limit=1",
  );
  expect(response.ok()).toBe(true);
  const bonusCompletions =
    (await response.json()) as Schemas["LeaderboardList"];
  await track.getByRole("link", { name: "Bonuses" }).click();
  await expect(page).toHaveURL(/\?track=bonuses$/);
  if (bonuses.standings.length) {
    await expect(
      standings
        .getByText(
          new RegExp(
            `^${numbers.format(Math.max(bonuses.total, bonusCompletions.total))} players`,
          ),
        )
        .filter({ visible: true }),
    ).toBeVisible();
    await expect
      .poll(() =>
        table
          .locator("..")
          .evaluate((element) => element.scrollWidth === element.clientWidth),
      )
      .toBe(true);
    const leader = bonuses.standings[0]!;
    await expect(
      table.getByRole("columnheader", { name: "Bonuses finished" }),
    ).toBeVisible();
    await expect(row.getByRole("cell").nth(5)).toHaveText("—");
    await expect(row.getByRole("cell").nth(6)).toHaveText(
      leader.world_records == null ? "—" : numbers.format(leader.world_records),
    );
  }
});

test("every available header sorts the full board and toggles direction", async ({
  page,
  request,
}) => {
  const { standings: points, out_of } = await allPoints(request);
  await page.goto("/leaderboards");
  const table = page.getByRole("table", { name: "Leaderboard standings" });
  const firstRow = table.getByRole("row").nth(1);
  const alphabetical = new Intl.Collator("en", {
    sensitivity: "base",
    numeric: true,
  });
  const byName = points.toSorted((a, b) =>
    alphabetical.compare(a.player.name, b.player.name),
  );
  const playerLink = (standing: Standing) =>
    `/players/${standing.player.steamid64}`;
  const cases = [
    {
      label: "Rank",
      column: "rank",
      asc: points[0]!,
      desc: points.toSorted((a, b) => b.rank - a.rank)[0]!,
    },
    {
      label: "Player",
      column: "player",
      asc: byName[0]!,
      desc: points.toSorted((a, b) =>
        alphabetical.compare(b.player.name, a.player.name),
      )[0]!,
    },
    {
      label: "Points",
      column: "points",
      asc: points.toSorted((a, b) => a.points - b.points)[0]!,
      desc: points[0]!,
    },
    {
      label: "Maps finished",
      column: "finished",
      asc: points.toSorted((a, b) => a.completed - b.completed)[0]!,
      desc: points.toSorted((a, b) => b.completed - a.completed)[0]!,
    },
    ...(out_of
      ? [
          {
            label: "Completion",
            column: "completion",
            asc: points.toSorted((a, b) => a.completed - b.completed)[0]!,
            desc: points.toSorted((a, b) => b.completed - a.completed)[0]!,
          },
        ]
      : []),
  ];
  const holders = points.filter((row) => row.world_records != null);
  if (holders.length)
    cases.push({
      label: "World records",
      column: "records",
      asc: holders.toSorted((a, b) => a.world_records! - b.world_records!)[0]!,
      desc: holders.toSorted((a, b) => b.world_records! - a.world_records!)[0]!,
    });

  for (const { label, column, asc, desc } of cases) {
    const header = table.getByRole("columnheader", {
      name: label,
      exact: true,
    });
    const link = header.getByRole("link");
    const initial =
      column === "rank" || column === "player" ? "ascending" : "descending";
    await link.click();
    await expect(header).toHaveAttribute("aria-sort", initial);
    await expect(firstRow.getByRole("link")).toHaveAttribute(
      "href",
      playerLink(initial === "ascending" ? asc : desc),
    );
    await expect(firstRow.getByRole("cell").first()).toHaveText(
      String((initial === "ascending" ? asc : desc).rank),
    );
    await link.click();
    await expect(header).toHaveAttribute(
      "aria-sort",
      initial === "ascending" ? "descending" : "ascending",
    );
    await expect(firstRow.getByRole("link")).toHaveAttribute(
      "href",
      playerLink(initial === "ascending" ? desc : asc),
    );
  }

  if (points.length > 60) {
    await page.goto("/leaderboards?sort=player&page=4");
    await page.getByRole("link", { name: "Next page" }).click();
    await expect(page).toHaveURL(/sort=player&page=5$/);
    await expect(firstRow.getByRole("link")).toHaveAttribute(
      "href",
      playerLink(byName[60]!),
    );
  }
});

test("old links preserve their track and only the table scrolls on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto("/leaderboards/completed?track=bonuses");
  await expect(page).toHaveURL(/\/leaderboards\?sort=finished&track=bonuses$/);
  await page.goto("/leaderboards?points_page=1");
  await expect(page).toHaveURL(/\/leaderboards$/);
  const table = page.getByRole("table", { name: "Leaderboard standings" });
  const scrollBox = table.locator("..");
  await expect(
    table.getByRole("row").nth(1).getByRole("link"),
  ).toBeInViewport();
  await expect
    .poll(() =>
      scrollBox.evaluate(
        (element) => element.scrollWidth > element.clientWidth,
      ),
    )
    .toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
  await scrollBox.evaluate((element) => {
    element.scrollLeft = element.scrollWidth;
  });
  await expect(
    table.getByRole("columnheader", { name: "Bonus records" }),
  ).toBeInViewport();
});

test("a late page request does not undo a header sort", async ({
  page,
  request,
}) => {
  const nextChunk = await board(request, "?limit=60&offset=60");
  test.skip(
    nextChunk.standings.length === 0,
    "This API has only one chunk of standings.",
  );
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  const url = (candidate: URL) =>
    candidate.pathname === "/v1/leaderboards/points" &&
    candidate.searchParams.get("offset") === "60";
  await page.route(url, async (route) => {
    await wait;
    await route.fulfill({ json: nextChunk });
  });
  try {
    const pending = page.waitForRequest((request) =>
      url(new URL(request.url())),
    );
    await page.goto("/leaderboards?page=4");
    await pending;
    await page.getByRole("link", { name: "Next page" }).click();
    const finished = page.getByRole("columnheader", { name: "Maps finished" });
    await finished.getByRole("link").click();
    await expect(page).toHaveURL(/\?sort=finished$/);
    const settled = page.waitForResponse((response) =>
      url(new URL(response.url())),
    );
    release();
    await (await settled).finished();
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    await expect(page).toHaveURL(/\?sort=finished$/);
    await expect(finished).toHaveAttribute("aria-sort", "descending");
  } finally {
    release();
  }
});
