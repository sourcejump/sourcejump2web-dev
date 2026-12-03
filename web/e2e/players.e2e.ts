import { expect, test } from "@playwright/test";
import type { Schemas } from "../src/api/client";
import { formatTime } from "../src/features/runs/time";

test("latest map and time have independent hover targets", async ({ page }) => {
  await page.goto("/players");
  const table = page.getByRole("table", {
    name: "Players and their latest runs",
  });
  const row = table.getByRole("row").nth(1);
  const profile = row.locator('a[href^="/players/"]');
  const map = row.locator('a[href^="/maps/"]');
  const time = row.locator('a[href^="/runs/"]');
  const base = await profile.evaluate((el) => getComputedStyle(el).color);
  await profile.hover();
  await expect(profile).toHaveCSS("color", "rgb(61, 139, 255)");
  const highlight = await row.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  await map.hover({ position: { x: 1, y: 6 } });
  await expect(map).toHaveCSS("color", "rgb(61, 139, 255)");
  await expect(profile).toHaveCSS("color", base);
  await expect(row).toHaveCSS("background-color", highlight);
  await time.hover({ position: { x: 1, y: 6 } });
  await expect(time).toHaveCSS("text-decoration-line", "underline");
  await expect(profile).toHaveCSS("color", base);
  await expect(row).toHaveCSS("background-color", highlight);
});

test("the directory fits its desktop columns without horizontal scrolling", async ({
  page,
}) => {
  await page.goto("/players");
  const table = page.getByRole("table", {
    name: "Players and their latest runs",
  });
  const scroller = table.locator("..");
  const counts = table.getByText(/^\d+ runs?$/, { exact: true });
  for (const width of [768, 1042, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(
      table.getByRole("columnheader", { name: "Last active" }),
    ).toBeVisible();
    await expect
      .poll(() => scroller.evaluate((el) => el.scrollWidth - el.clientWidth))
      .toBe(0);
    await expect(counts.first()).toBeVisible();
    expect(
      await counts.evaluateAll((nodes) =>
        nodes.every(
          (node) =>
            node.scrollWidth <= node.clientWidth &&
            node.getBoundingClientRect().right <=
              node.closest("td")!.getBoundingClientRect().right,
        ),
      ),
    ).toBeTruthy();
  }
  const history = page.getByRole("region", { name: "Player history" });
  const directory = page.getByRole("region", { name: "Player directory" });
  expect((await history.boundingBox())?.width).toBe(
    (await directory.boundingBox())?.width,
  );
});

test("player history is visible on a phone and the directory fits beside the latest runs", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/players");

  const directory = page.getByRole("region", { name: "Player directory" });
  const table = directory.getByRole("table");
  const scroller = table.locator("..");
  await expect(table).toBeVisible();
  expect(await scroller.evaluate((el) => el.scrollWidth)).toBe(
    await scroller.evaluate((el) => el.clientWidth),
  );
  await expect(
    table.getByRole("columnheader", { name: "Last 30 days" }),
  ).toBeHidden();

  const history = page.getByRole("region", { name: "Player history" });
  await expect(history).toBeVisible();
  const range = history.getByRole("group", { name: "Player history range" });
  await expect(range.getByRole("button", { name: "All time" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await range.getByRole("button", { name: "Month" }).click();
  await expect(range.getByRole("button", { name: "Month" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const plot = history.getByRole("img", { name: /Cumulative players/ });
  await expect(plot).toBeVisible();
  await plot.focus();
  const point = history.locator("p[aria-live]");
  const latest = await point.textContent();
  await plot.press("Home");
  await expect(point).not.toHaveText(latest ?? "");

  const run = table.locator('a[href^="/runs/"]').first();
  await expect(run).toContainText(/\d+\.\d{3}/);
  await run.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(/\/players\?run=\d+/);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("mobile latest runs put the map over a single line of run details", async ({
  page,
}) => {
  await page.setViewportSize({ width: 466, height: 900 });
  await page.goto("/players");
  const table = page.getByRole("table", {
    name: "Players and their latest runs",
  });
  const row = table.getByRole("row").nth(1);
  const map = row.locator('a[href^="/maps/"]');
  const time = row.locator('a[href^="/runs/"]');
  const details = time.locator("..");
  const style = details.locator(":scope > span").last();
  await expect(style).toBeVisible();
  const [mapBox, timeBox, styleBox] = await Promise.all([
    map.boundingBox(),
    time.boundingBox(),
    style.boundingBox(),
  ]);
  expect(timeBox!.y).toBeGreaterThan(mapBox!.y);
  expect(styleBox!.x).toBeGreaterThan(timeBox!.x);
  expect(
    Math.abs(
      styleBox!.y + styleBox!.height / 2 - timeBox!.y - timeBox!.height / 2,
    ),
  ).toBeLessThan(3);
  const tier = row.locator('[data-tooltip^="Tier "]');
  if (await tier.count()) {
    await expect(tier).toBeVisible();
    const tierBox = (await tier.boundingBox())!;
    expect(tierBox.x).toBeLessThan(mapBox!.x);
  }
});

test("short and longer searches return literal name matches", async ({
  page,
}) => {
  await page.goto("/players");
  const directory = page.getByRole("region", { name: "Player directory" });
  const search = directory.getByRole("searchbox", { name: "Search players" });
  const names = directory
    .getByRole("table")
    .locator('a[href^="/players/"] span.truncate[data-tooltip]');
  for (const query of ["a", "sam"]) {
    await search.fill(query);
    await expect(page).toHaveURL(new RegExp(`/players\\?q=${query}$`));
    await expect(names.first()).toBeVisible();
    expect(
      (await names.allTextContents()).every((name) =>
        name.toLowerCase().includes(query),
      ),
    ).toBe(true);
  }
});

test("a current world record puts its lead inside the WR badge", async ({
  page,
}) => {
  await page.goto("/players");
  const table = page.getByRole("table", {
    name: "Players and their latest runs",
  });
  const badge = table
    .locator('[data-tooltip="Lead over second place"]:visible')
    .first();
  await expect(badge).toHaveText(/^WR\s*−\d/);
  await expect(badge).toHaveClass(/\btext-accent\b/);
});

test("the directory shows and opens the latest finish even when it missed the PB", async ({
  page,
  request,
}) => {
  const response = await request.get("/v1/players");
  expect(response.ok()).toBeTruthy();
  const { players }: Schemas["PlayerList"] = await response.json();
  const player = players.find((item) => item.latest_run?.placement === null);
  if (!player?.latest_run) throw new Error("Expected a non-PB latest run");
  const latest = player.latest_run;

  await page.goto("/players");
  const table = page.getByRole("table", {
    name: "Players and their latest runs",
  });
  await expect(
    table.getByRole("columnheader", { name: /Latest run/ }),
  ).toBeVisible();
  await expect(
    table.locator('[data-tooltip="Gap to world record"]'),
  ).toHaveCount(0);
  const row = table.getByRole("row").filter({
    has: page.locator(`a[href="/players/${player.steamid64}"]`),
  });
  const run = row.locator('a[href^="/runs/"]');
  await expect(run).toHaveAttribute("href", `/runs/${latest.run_id}`);
  await expect(
    run
      .getByText(formatTime(latest.time), { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await expect(row.locator("time:visible")).toHaveAttribute(
    "datetime",
    latest.finished_at,
  );
  await run.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`[?&]run=${latest.run_id}$`));
  await expect(
    page.getByRole("dialog").getByText("Not a personal best"),
  ).toBeVisible();
});

test("player pagination replaces the page and restores earlier rows", async ({
  page,
}) => {
  await page.goto("/players");
  const table = page.getByRole("table", {
    name: "Players and their latest runs",
  });
  await expect(table).toBeVisible();
  const pager = page.getByRole("navigation", { name: "Pages", exact: true });
  const second = pager.getByRole("link", { name: "2", exact: true });
  test.skip(
    (await second.count()) === 0,
    "The API fixture has only one page of active players.",
  );
  const players = table.locator('a[href^="/players/"]');
  const original = await players.evaluateAll((links) =>
    links.map((link) => link.getAttribute("href")),
  );

  await second.click();
  await expect(page).toHaveURL(/\/players\?page=2$/);
  await expect(second).toHaveAttribute("aria-current", "page");
  const more = await players.evaluateAll((links) =>
    links.map((link) => link.getAttribute("href")),
  );
  expect(more.length).toBeGreaterThan(0);
  expect(more.every((href) => !original.includes(href))).toBe(true);

  const first = pager.getByRole("link", { name: "1", exact: true });
  await first.click();
  await expect(first).toHaveAttribute("aria-current", "page");
  expect(
    await players.evaluateAll((links) =>
      links.map((link) => link.getAttribute("href")),
    ),
  ).toEqual(original);
});

test("typing a SteamID searches live and keeps the selected player history range", async ({
  page,
}) => {
  await page.goto("/players");
  const directory = page.getByRole("region", { name: "Player directory" });
  const profiles = directory.getByRole("table").locator('a[href^="/players/"]');
  const profile = await profiles.first().getAttribute("href");
  if (!profile) throw new Error("No profile link in the player directory");
  const steamId = profile.split("/").at(-1)!;

  const search = directory.getByRole("searchbox", { name: "Search players" });
  const history = page.getByRole("region", { name: "Player history" });
  const month = history.getByRole("button", { name: "Month" });
  await month.click();
  await expect(month).toHaveAttribute("aria-pressed", "true");
  await search.pressSequentially(steamId, { delay: 25 });
  await expect(page).toHaveURL(new RegExp(`[?&]q=${steamId}`));
  await expect(profiles).toHaveCount(1);
  await expect(history).toBeVisible();
  await expect(month).toHaveAttribute("aria-pressed", "true");
  await expect(profiles.first()).toHaveAttribute("href", profile);
  await profiles.first().click();
  await expect(page).toHaveURL(new RegExp(`/players/${steamId}$`));
});
