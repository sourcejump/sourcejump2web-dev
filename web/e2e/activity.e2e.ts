import { expect, test } from "@playwright/test";
import type { Schemas } from "../src/api/client";
import { formatTime } from "../src/features/runs/time";

test("activity fits on desktop and mobile and colors signed record gaps", async ({
  page,
}) => {
  await page.goto("/activity");
  const table = page.getByRole("table", { name: "Recent runs" });
  const scroller = table.locator("..");
  const slower = table
    .locator('[data-tooltip*="Gap to current world record"]')
    .filter({ hasText: /^\(\+.+\)$/ })
    .first();
  const faster = table
    .locator('[data-tooltip="Improvement over the previous world record"]')
    .filter({ hasText: /^\(−.+\)$/ })
    .first();
  await expect(slower).toHaveClass(/\btext-danger\b/);
  await expect(faster).toHaveClass(/\btext-success\b/);

  const times = table.locator('a[href^="/runs/"]:not([href*="#"])');
  for (const width of [320, 390, 466, 768, 1042, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(slower).toBeVisible();
    await expect
      .poll(() => scroller.evaluate((el) => el.scrollWidth - el.clientWidth))
      .toBe(0);
    expect(await page.locator("html").evaluate((el) => el.scrollWidth)).toBe(
      width,
    );
    expect(
      await times.evaluateAll(
        (links, singleLine) =>
          links
            .filter((link) => {
              const time = link.querySelector("span")!;
              const gap =
                link.parentElement?.querySelector("span[data-tooltip]");
              const bounds = time.getBoundingClientRect();
              const wrappedText = (gap ? [time, gap] : [time]).some(
                (span) =>
                  span.getBoundingClientRect().height >
                  parseFloat(getComputedStyle(span).lineHeight) + 0.5,
              );
              return (
                wrappedText ||
                (singleLine &&
                  gap != null &&
                  gap.getBoundingClientRect().top >= bounds.bottom)
              );
            })
            .map((link) => link.textContent),
        width >= 768,
      ),
    ).toEqual([]);
  }

  const wrCell = faster.locator("xpath=ancestor::td");
  const wr = wrCell.getByText("WR", { exact: true });
  const wrTime = wrCell.locator("a > span").first();
  const [badgeBox, timeBox, deltaBox] = await Promise.all([
    wr.boundingBox(),
    wrTime.boundingBox(),
    faster.boundingBox(),
  ]);
  expect(badgeBox!.x + badgeBox!.width).toBeLessThan(timeBox!.x);
  expect(timeBox!.x + timeBox!.width).toBeLessThan(deltaBox!.x);
  expect(
    Math.abs(
      badgeBox!.y + badgeBox!.height / 2 - timeBox!.y - timeBox!.height / 2,
    ),
  ).toBeLessThan(3);
  const baseColor = await wrTime.evaluate((el) => getComputedStyle(el).color);
  await wrTime.hover();
  await expect(wrTime).toHaveCSS("color", baseColor);
  await expect(wrTime).toHaveCSS("text-decoration-color", "rgb(255, 255, 255)");
  await expect(wrTime).toHaveCSS("text-decoration-line", "underline");

  await table.locator('a[href^="/runs/"]:not([href*="#"])').first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(/\/activity\?run=\d+$/);
});

test("activity hover follows the player except for the map and time", async ({
  page,
}) => {
  await page.goto("/activity");
  const row = page
    .getByRole("table", { name: "Recent runs" })
    .getByRole("row")
    .nth(1);
  const player = row.locator('a[href^="/players/"]');
  const map = row.locator('a[href^="/maps/"]:visible');
  const time = row.locator('a[href^="/runs/"]:not([href*="#"])');
  const base = await player.evaluate((el) => getComputedStyle(el).color);
  const finished = await row.locator("td:visible").nth(2).boundingBox();
  await page.mouse.move(finished!.x + 80, finished!.y + 4);
  await expect(player).toHaveCSS("color", "rgb(61, 139, 255)");
  const highlight = await row.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  await map.hover({ position: { x: 1, y: 6 } });
  await expect(map).toHaveCSS("color", "rgb(61, 139, 255)");
  await expect(player).toHaveCSS("color", base);
  await expect(row).toHaveCSS("background-color", highlight);
  await time.hover({ position: { x: 1, y: 6 } });
  await expect(time.locator("span").first()).toHaveCSS(
    "text-decoration-line",
    "underline",
  );
  await expect(player).toHaveCSS("color", base);
  await expect(row).toHaveCSS("background-color", highlight);
});

test("mobile Activity separates player and map when both columns fit", async ({
  page,
}) => {
  await page.goto("/activity");
  const table = page.getByRole("table", { name: "Recent runs" });
  for (const width of [320, 390, 466, 550]) {
    await page.setViewportSize({ width, height: 900 });
    const combined = width === 320;
    await expect(
      table.getByRole("columnheader", {
        name: combined ? "Player / map" : "Map",
        exact: true,
      }),
    ).toBeVisible();
    const maps = table.locator('a[href^="/maps/"]:visible');
    await expect(maps.first()).toBeVisible();
    const playerCell = table.getByRole("row").nth(1).locator("td").first();
    const avatar = playerCell.locator(
      "img:visible, [aria-hidden].rounded-full:visible",
    );
    await expect(avatar).toBeVisible();
    await expect(avatar).toHaveCSS("width", combined ? "20px" : "24px");
    const [picture, map] = await Promise.all([
      avatar.boundingBox(),
      maps.first().boundingBox(),
    ]);
    if (combined) {
      expect(map!.y).toBeGreaterThanOrEqual(picture!.y + picture!.height - 4);
      expect(map!.x).toBeLessThanOrEqual(picture!.x);
    } else {
      const player = (await playerCell.boundingBox())!;
      expect(map!.x).toBeGreaterThanOrEqual(player.x + player.width);
    }
    expect(
      await maps.evaluateAll((links) =>
        links.every(
          (link) =>
            getComputedStyle(link).whiteSpace === "normal" &&
            getComputedStyle(link).textOverflow !== "ellipsis" &&
            link.scrollWidth <= link.clientWidth,
        ),
      ),
    ).toBeTruthy();
  }
  await page.setViewportSize({ width: 930, height: 900 });
  await expect(
    table.getByRole("columnheader", { name: "Map", exact: true }),
  ).toBeVisible();
});

test("only the current board record gets a WR badge", async ({
  page,
  request,
}) => {
  const response = await request.get("/v1/runs?records=true&limit=25");
  expect(response.ok()).toBeTruthy();
  const { runs }: Schemas["RecentRuns"] = await response.json();
  const boardKey = (run: Schemas["RecentRun"]) =>
    JSON.stringify([run.map, run.style, run.track]);
  const pair = runs.find((run, index) =>
    runs
      .slice(0, index)
      .some(
        (newer) => boardKey(newer) === boardKey(run) && newer.time < run.time,
      ),
  );
  test.skip(!pair, "The fixture has no superseded records on this page.");
  if (!pair) return;
  const query = new URLSearchParams({
    style: pair.style,
    track: String(pair.track),
    limit: "1",
  });
  const responseBoard = await request.get(
    `/v1/maps/${encodeURIComponent(pair.map)}/leaderboard?${query}`,
  );
  expect(responseBoard.ok()).toBeTruthy();
  const { entries }: Schemas["Leaderboard"] = await responseBoard.json();
  const record = entries[0]!;

  await page.goto("/activity?show=records");
  const row = (id: number) =>
    page
      .getByRole("row")
      .filter({ has: page.locator(`a[href="/runs/${id}"]`) });
  const former = row(pair.run_id);
  await expect(former.getByText("WR", { exact: true })).toHaveCount(0);
  await expect(
    former.locator('[data-tooltip*="Former world record"]'),
  ).toHaveText(`(+${formatTime(pair.time - record.time)})`);
  if (runs.some((run) => run.run_id === record.run_id)) {
    await expect(
      row(record.run_id).getByText("WR", { exact: true }),
    ).toBeVisible();
  }
});

test("run history totals and keyboard readouts match the selected API range", async ({
  page,
  request,
}) => {
  await page.goto("/activity");
  const history = page.getByRole("region", { name: "Run history" });
  await expect(
    history.getByRole("button", { name: "All time", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const readout = history.locator("p[aria-live]");
  const number = new Intl.NumberFormat("en");
  for (const [range, label] of [
    ["month", "Month"],
    ["all", "All time"],
  ] as const) {
    const response = await request.get(`/v1/daily-totals/runs?range=${range}`);
    expect(response.ok()).toBeTruthy();
    const { points }: import("../src/api/client").Schemas["RunTotals"] =
      await response.json();
    const runs = points.reduce((sum, point) => sum + point.runs, 0);
    await history.getByRole("button", { name: label, exact: true }).click();
    await expect(readout).toContainText(`${number.format(runs)} runs`);
    const plot = history.getByRole("img", {
      name: new RegExp(label.toLowerCase()),
    });
    await plot.focus();
    await plot.press("Home");
    await expect(readout).toContainText(number.format(points[0]!.runs));
    await expect(readout).not.toContainText("Range totals");
    await plot.press("Tab");
  }

  await history
    .getByRole("button", { name: "Collapse run history" })
    .press("Enter");
  await expect(history.locator("header")).toHaveText(
    /^Run history\s*[\d,]+ runs?\s*[\d,]+ world records?$/,
  );
});

test("numbered pages replace runs, preserve filters, and support a direct jump", async ({
  page,
}) => {
  await page.goto("/activity?show=records");
  const table = page.getByRole("table", { name: "Recent runs" });
  const runs = table.locator('a[href^="/runs/"]:not([href*="#"])');
  const list = () =>
    runs.evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  await expect(runs).toHaveCount(25);
  const original = await list();
  const history = page.getByRole("region", { name: "Run history" });
  await history.getByRole("button", { name: "Year" }).click();

  const pager = page.getByRole("navigation", { name: "Pages", exact: true });
  await pager.getByRole("link", { name: "Next page" }).click();
  await expect(page).toHaveURL(/\/activity\?show=records&page=2$/);
  await expect(
    pager.getByRole("link", { name: "2", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(runs).toHaveCount(25);
  const second = await list();
  expect(second.every((href) => !original.includes(href))).toBeTruthy();
  await expect(history.getByRole("button", { name: "Year" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await pager.getByRole("spinbutton", { name: "Page number" }).fill("3");
  await pager.getByRole("button", { name: "Go" }).click();
  await expect(page).toHaveURL(/\/activity\?show=records&page=3$/);
  await expect(
    pager.getByRole("link", { name: "3", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: "Track All" }).click();
  await page.getByRole("menuitemradio", { name: "Main" }).click();
  await expect(page).toHaveURL(/\/activity\?track=main&show=records$/);
  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/activity$/);
});

test("an out-of-range activity page offers a way back with filters intact", async ({
  page,
}) => {
  await page.goto("/activity?show=records&page=999999");
  await expect(page.getByText("No runs on this page.")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Back to page 1" }),
  ).toHaveAttribute("href", "/activity?show=records");
});
