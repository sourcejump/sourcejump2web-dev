// The standings page and its filters, checked against the configured SourceJump API.
import { expect, test, type APIRequestContext } from "@playwright/test";
import type { Schemas } from "../src/api/client";

const numbers = new Intl.NumberFormat("en");
const percent = new Intl.NumberFormat("en", {
  style: "percent",
  maximumFractionDigits: 2,
});

async function board(request: APIRequestContext, query: string) {
  const response = await request.get(`/v1/leaderboards/${query}`);
  expect(response.ok()).toBe(true);
  return (await response.json()) as Schemas["LeaderboardList"];
}

test("one table ranks by points or completions and shows the relevant records", async ({
  page,
  request,
}) => {
  const points = await board(request, "points?limit=1");
  const first = points.standings[0]!;
  await page.goto("/leaderboards");
  const standings = page.getByRole("region", { name: "Standings" });
  const table = standings.getByRole("table");
  await expect(table).toHaveCount(1);
  await expect(
    table.getByRole("columnheader", { name: "Points" }),
  ).toHaveAttribute("aria-sort", "descending");
  await expect(table.getByRole("row").nth(1).getByRole("cell")).toHaveText([
    String(first.rank),
    first.player.name,
    numbers.format(first.points),
    numbers.format(first.completed),
    points.out_of ? percent.format(first.completed / points.out_of) : "—",
    first.world_records == null ? "—" : numbers.format(first.world_records),
  ]);
  await standings.getByText("How points work").click();
  await expect(
    standings.getByText(/Each style counts on its own/),
  ).toBeVisible();

  if (points.total > 15) {
    const next = await board(request, "points?limit=1&offset=15");
    await standings.getByRole("link", { name: "Next page" }).click();
    await expect(page).toHaveURL(/\?page=2$/);
    await expect(table.getByRole("row").nth(1)).toContainText(
      next.standings[0]!.player.name,
    );
    await page.goBack();
    await expect(table.getByRole("row").nth(1)).toContainText(
      first.player.name,
    );
  }

  await standings.getByRole("button", { name: "Rank by Points" }).click();
  await page.getByRole("menuitemradio", { name: "Completed maps" }).click();
  await expect(page).toHaveURL(/\?rank=completed$/);
  await expect(table).toHaveCount(1);
  await expect(
    table.getByRole("columnheader", { name: "Maps finished" }),
  ).toHaveAttribute("aria-sort", "descending");

  await standings
    .getByRole("navigation", { name: "Track" })
    .getByRole("link", { name: "Bonuses" })
    .click();
  await expect(page).toHaveURL(/rank=completed&track=bonuses/);
  const bonuses = await board(request, "completed?track=bonuses&limit=1");
  if (bonuses.standings.length) {
    await expect(
      table.getByRole("columnheader", { name: "Bonus records" }),
    ).toBeVisible();
    await expect(table.getByRole("row").nth(1)).toContainText(
      bonuses.standings[0]!.player.name,
    );
  } else {
    await expect(
      standings.getByText("Nobody has finished one yet."),
    ).toBeVisible();
  }
});

test("old links keep their choice and a narrow viewport scrolls only the table", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto("/leaderboards/completed?track=bonuses");
  await expect(page).toHaveURL(/\/leaderboards\?rank=completed&track=bonuses$/);
  await page.goto("/leaderboards?points_page=1");
  await expect(page).toHaveURL(/\/leaderboards$/);

  const table = page.getByRole("table", { name: "Players ranked by points" });
  const scrollBox = table.locator("..");
  const player = table.getByRole("row").nth(1).getByRole("link").first();
  await expect(player).toBeInViewport();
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
    table.getByRole("columnheader", { name: "World records" }),
  ).toBeInViewport();
});

test("a late page request keeps the newly selected ranking", async ({
  page,
  request,
}) => {
  const nextChunk = await board(request, "points?limit=60&offset=60");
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
    const standings = page.getByRole("region", { name: "Standings" });
    await standings.getByRole("link", { name: "Next page" }).click();
    await standings.getByRole("button", { name: "Rank by Points" }).click();
    await page.getByRole("menuitemradio", { name: "Completed maps" }).click();
    await expect(page).toHaveURL(/\?rank=completed$/);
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
    await expect(page).toHaveURL(/\?rank=completed$/);
    await expect(
      standings.getByRole("table", {
        name: "Players ranked by completed tracks",
      }),
    ).toBeVisible();
  } finally {
    release();
  }
});
