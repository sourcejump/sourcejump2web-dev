// Map detail keeps time order by default and sorts the full board before paginating.
import { expect, test } from "@playwright/test";
import type { Schemas } from "../src/api/client";
import { formatTime } from "../src/features/runs/time";

const map = process.env.SJ_E2E_MAP ?? "bhop_forest";

test("country flag labels do not mismatch during hydration", async ({
  page,
}) => {
  const hydrationErrors: string[] = [];
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /hydrated|hydration/i.test(message.text())
    ) {
      hydrationErrors.push(message.text());
    }
  });

  await page.goto(`/maps/${encodeURIComponent(map)}?style=normal`);
  await expect(page.getByRole("img", { name: "Macao" })).toBeVisible();
  expect(hydrationErrors).toEqual([]);
});

test("sorts the full map board and replaces rows when paging", async ({
  page,
  request,
}) => {
  const path = `/v1/maps/${encodeURIComponent(map)}/leaderboard`;
  const response = await request.get(path, {
    params: { style: "normal", limit: 100 },
  });
  expect(response.ok()).toBeTruthy();
  let board: Schemas["Leaderboard"] = await response.json();
  const entries = [...board.entries];
  test.skip(entries.length < 2, "The fixture needs multiple times.");
  while (board.next_cursor) {
    const next = await request.get(path, {
      params: { style: "normal", limit: 100, cursor: board.next_cursor },
    });
    expect(next.ok()).toBeTruthy();
    board = await next.json();
    entries.push(...board.entries);
  }

  const [fastest, runnerUp] = entries;
  if (!fastest || !runnerUp)
    throw new Error("The fixture needs multiple times.");
  const fastestTime = formatTime(fastest.time);
  const secondPage = entries[25];

  await page.goto(`/maps/${encodeURIComponent(map)}?style=normal`);
  const table = page.getByRole("table", { name: "Personal bests" });
  const timeHeader = table.getByRole("columnheader", {
    name: "Time",
    exact: true,
  });
  const rows = table.locator("tbody tr");
  const firstTime = () => rows.first().getByRole("cell").nth(2);
  await expect(timeHeader).not.toHaveAttribute("aria-sort", /.+/);
  await expect(timeHeader.locator("svg")).toHaveCount(0);
  await expect(firstTime()).toHaveText(fastestTime);
  if (Math.round((runnerUp.time - fastest.time) * 1000) > 0) {
    await expect(
      rows.nth(1).getByRole("cell").nth(4).locator("span"),
    ).toHaveClass(/text-danger/);
  }

  if (secondPage) {
    const pages = page.getByRole("navigation", { name: "Pages" });
    await pages.getByRole("link", { name: "Next page" }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(rows).toHaveCount(Math.min(entries.length - 25, 25));
    await expect(firstTime()).toHaveText(formatTime(secondPage.time));
    await pages.getByRole("link", { name: "Previous page" }).click();
    await expect(firstTime()).toHaveText(fastestTime);

    const target = Math.ceil(entries.length / 25);
    const lastPage = entries[(target - 1) * 25];
    if (!lastPage) throw new Error("The last page is missing.");
    await pages
      .getByRole("spinbutton", { name: "Page number" })
      .fill(String(target));
    await pages.getByRole("button", { name: "Go" }).click();
    await expect(page).toHaveURL(new RegExp(`page=${target}`));
    await expect(firstTime()).toHaveText(formatTime(lastPage.time));
  }

  async function expectDefaultTimeOrder() {
    await expect(timeHeader).not.toHaveAttribute("aria-sort", /.+/);
    await expect(timeHeader.locator("svg")).toHaveCount(0);
    await expect(
      table.getByRole("columnheader", { name: "Jumps" }).locator("svg"),
    ).toHaveCount(0);
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get("style") === "normal" &&
        !url.searchParams.has("sort") &&
        !url.searchParams.has("direction") &&
        !url.searchParams.has("page"),
    );
    await expect(firstTime()).toHaveText(fastestTime);
  }

  await timeHeader.getByRole("button").click();
  await expect(timeHeader).toHaveAttribute("aria-sort", "ascending");
  await expect(timeHeader.locator("svg")).toHaveCount(1);
  await expect(firstTime()).toHaveText(fastestTime);
  await timeHeader.getByRole("button").click();
  await expect(timeHeader).toHaveAttribute("aria-sort", "descending");
  await expect(firstTime()).toHaveText(formatTime(entries.at(-1)!.time));
  await timeHeader.getByRole("button").click();
  await expectDefaultTimeOrder();

  const jumps = table.getByRole("columnheader", { name: "Jumps" });
  await jumps.getByRole("button").click();
  await expect(jumps).toHaveAttribute("aria-sort", "ascending");
  await expect(rows.first().getByRole("cell").nth(5)).toHaveText(
    String(Math.min(...entries.map((entry) => entry.jumps))),
  );
  await jumps.getByRole("button").click();
  await expect(jumps).toHaveAttribute("aria-sort", "descending");
  await expect(rows.first().getByRole("cell").nth(5)).toHaveText(
    String(Math.max(...entries.map((entry) => entry.jumps))),
  );
  await jumps.getByRole("button").click();
  await expectDefaultTimeOrder();
});

test("keeps the chart, map tabs and controls usable on a narrow phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.addInitScript(() => {
    localStorage.setItem("sourcejump:chart:map-record-history", "collapsed");
  });
  await page.goto(`/maps/${encodeURIComponent(map)}`);
  await expect(
    page.getByRole("heading", { name: map, exact: true }),
  ).toBeVisible();
  const history = page.getByRole("region", {
    name: /^(WR|Pre-2\.0 record) history$/,
  });
  await expect(
    history.getByRole("group", { name: /record history\. Each point/ }),
  ).toBeVisible();
  await expect(
    history.getByRole("button", { name: /^(Collapse|Expand)/ }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Style/ })).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "View" })
      .getByRole("link", { name: "Zones" }),
  ).toBeVisible();
  expect(await page.locator("html").evaluate((el) => el.scrollWidth)).toBe(320);
});

test("starts and unloads the 3D zones viewer only on request", async ({
  page,
  request,
}) => {
  test.setTimeout(60_000);
  const response = await request.get(`/v1/maps/${encodeURIComponent(map)}`);
  expect(response.ok()).toBeTruthy();
  const detail: Schemas["MapDetail"] = await response.json();
  const file = detail.viewer_file;
  test.skip(!file, "The map fixture needs a published 3D file.");
  if (!file) throw new Error("The fixture has no 3D file.");

  const zonePath = `/v1/maps/${encodeURIComponent(map)}/zones`;
  const viewerPath = new URL(file.url).pathname;
  const requests: string[] = [];
  const stockResponses = new Map<string, number[]>();
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path === zonePath) requests.push(zonePath);
    if (path === viewerPath || path === `/v1/preview-assets${viewerPath}`)
      requests.push(viewerPath);
  });
  page.on("response", (response) => {
    const path = new URL(response.url()).pathname;
    if (path.startsWith("/v1/preview-assets/stock/")) {
      stockResponses.set(path, [
        ...(stockResponses.get(path) ?? []),
        response.status(),
      ]);
    }
  });

  await page.goto(`/maps/${encodeURIComponent(map)}`);
  expect(requests).toEqual([]);
  await page.getByRole("link", { name: "Zones", exact: true }).click();
  await expect(page).toHaveURL(/\/zones$/);
  const viewer = page.getByRole("region", { name: "3D zones" });
  const show = viewer.getByRole("button", { name: "Show zones in 3D" });
  const hide = viewer.getByRole("button", { name: "Hide zones" });
  const canvas = viewer.locator("canvas");
  await expect(show).toBeVisible();
  await expect(canvas).toHaveCount(0);
  expect(requests).toEqual([]);

  await show.click();
  await expect(hide).toBeVisible();
  await expect.poll(() => requests).toContain(viewerPath);
  const track = viewer.getByRole("group", { name: "Track" });
  await expect(track).toBeVisible({
    timeout: 30_000,
  });
  const controls = viewer.getByRole("group", {
    name: "3D viewer controls",
  });
  const keyboard = controls.getByRole("group", {
    name: "Keyboard controls",
  });
  const mouse = controls.getByRole("group", { name: "Mouse controls" });
  await expect(controls).toBeVisible();
  expect(await keyboard.locator("kbd").allTextContents()).toEqual([
    "W",
    "A",
    "S",
    "D",
    "Q",
    "E",
  ]);
  expect(await mouse.locator("kbd").allTextContents()).toEqual([
    "Right",
    "Scroll",
  ]);
  await expect(mouse).toContainText("Drag to look");
  await expect(keyboard).toContainText("down");
  await expect(keyboard).toContainText("up");
  await expect(mouse).toContainText("Forward/back");
  const stockArchives = [
    "cstrike_pak_dir.vpk",
    "hl2_textures_dir.vpk",
    "hl2_misc_dir.vpk",
  ];
  await expect
    .poll(() =>
      stockArchives.every((archive) =>
        [...stockResponses.keys()].some((path) => path.endsWith(archive)),
      ),
    )
    .toBe(true);
  expect(
    [...stockResponses.values()]
      .flat()
      .every((status) => status === 200 || status === 206),
  ).toBe(true);
  await expect(canvas).toHaveCount(1);
  await expect(viewer.getByRole("heading", { name: "3D zones" })).toHaveCount(
    0,
  );
  expect(
    await canvas.evaluate((el) => el.getBoundingClientRect().height),
  ).toBeLessThan(520);
  const trackPanel = track.locator("xpath=..");
  expect(await trackPanel.locator("button").allTextContents()).toEqual([
    "Main",
    "B1",
    "Start",
    "End",
  ]);
  expect(
    await trackPanel.evaluate((el) => el.getBoundingClientRect().width),
  ).toBeLessThan(256);
  expect(requests).toContain(zonePath);

  await hide.click();
  await expect(show).toBeFocused();
  await expect(canvas).toHaveCount(0);

  const pending = Promise.withResolvers<void>();
  const intercepted = Promise.withResolvers<void>();
  await page.route(`**${zonePath}`, async (route) => {
    intercepted.resolve();
    await pending.promise;
    await route.abort().catch(() => undefined);
  });
  try {
    await show.click();
    await intercepted.promise;
    await expect(viewer.getByRole("status")).toHaveText("Loading 3D zones…");
    await hide.click();
    await expect(show).toBeFocused();
    await expect(canvas).toHaveCount(0);
  } finally {
    pending.resolve();
  }
});
