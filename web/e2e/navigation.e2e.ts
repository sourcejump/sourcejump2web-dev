// Moving between pages swaps the content in place: no full page load, and the header stays.
import { expect, test } from "@playwright/test";
import type { Schemas } from "../src/api/client";
import { latestPerMap } from "../src/features/home/homeFormat";
import { formatTime } from "../src/features/runs/time";

test("following a link doesn't reload the page", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    (window as { stillHere?: boolean }).stillHere = true;
  });
  await page
    .getByRole("navigation", { name: "Main", exact: true })
    .getByRole("link", { name: "Maps", exact: true })
    .click();
  await expect(page).toHaveURL(/\/maps$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Maps");
  expect(
    await page.evaluate(() => (window as { stillHere?: boolean }).stillHere),
  ).toBe(true);
});

// The development seed has Sideways runs on bhop_forest. Point at an equivalent map when using another API.
const fixtureMap = process.env.SJ_E2E_MAP ?? "bhop_forest";

test("run dialogs and pages show signed record gaps with View map on the left", async ({
  page,
  request,
}) => {
  const records = await request.get(
    `/v1/maps/${encodeURIComponent(fixtureMap)}/records?style=normal&track=0&limit=2`,
  );
  expect(records.ok()).toBeTruthy();
  const { records: standings } = await records.json();
  const [first, second] = standings;

  await page.goto(`/maps?run=${first.run_id}`);
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText(formatTime(first.time), { exact: true }),
  ).toHaveClass("text-accent");
  await expect(
    dialog.locator('[data-tooltip="Lead over second place"]'),
  ).toHaveClass(/text-success/);
  await expect(
    dialog.locator('[data-tooltip="Lead over second place"]'),
  ).toHaveText(/^\(−.*\)$/);
  const map = dialog.getByRole("link", { name: "View map" });
  const run = dialog.getByRole("link", { name: "Run page" });
  expect((await map.boundingBox())!.x).toBeLessThan(
    (await run.boundingBox())!.x,
  );
  await run.click();
  await expect(
    page.locator('[data-tooltip="Lead over second place"]'),
  ).toHaveClass(/text-success/);

  await page.goto(`/maps?run=${second.run_id}`);
  await expect(
    dialog.getByText(formatTime(second.time), { exact: true }),
  ).toHaveClass("text-text");
  await expect(
    dialog.locator('[data-tooltip="Gap to world record"]'),
  ).toHaveClass(/text-danger/);
  await expect(
    dialog.locator('[data-tooltip="Gap to world record"]'),
  ).toHaveText(/^\(\+.*\)$/);
});

test("run pages show placement colors and start replay from the preview or a direct link", async ({
  page,
  request,
}) => {
  const response = await request.get(
    `/v1/maps/${encodeURIComponent(fixtureMap)}/leaderboard?style=normal&track=0&limit=3`,
  );
  expect(response.ok()).toBeTruthy();
  const { entries }: Schemas["Leaderboard"] = await response.json();
  expect(entries.length).toBeGreaterThan(0);
  const colors = ["text-gold", "text-silver", "text-bronze"];
  const summary = page.getByRole("region", { name: "Run summary" });
  const replay = page.locator("#replay");
  const play = replay.getByRole("button", { name: "Watch replay" });

  for (const entry of entries) {
    await page.goto(`/runs/${entry.run_id}`);
    await expect(
      summary.getByText(`#${entry.rank}`, { exact: true }),
    ).toHaveClass(colors[entry.rank - 1]!);
    if (entry.rank !== 1) continue;
    await expect(
      summary.getByText("World record", { exact: true }),
    ).toHaveClass(/text-warning/);
    await expect(
      summary.getByText(formatTime(entry.time), { exact: true }),
    ).toHaveClass(/text-gold/);
    if (!entry.has_replay) continue;

    await expect(play).toBeVisible();
    await expect(
      replay.getByText(formatTime(entry.time), { exact: true }),
    ).toHaveClass(/text-gold/);
    await expect(
      replay.getByRole("link", { name: entry.player.name, exact: true }),
    ).toHaveAttribute("href", `/players/${entry.player.steamid64}`);
    await expect(
      replay.getByRole("link", { name: fixtureMap, exact: true }),
    ).toHaveAttribute(
      "href",
      `/maps/${encodeURIComponent(fixtureMap)}?style=normal&track=0`,
    );
    await expect(
      summary.getByRole("link", { name: "Watch replay" }),
    ).toHaveCount(0);
    await play.click();
    await expect(play).toBeHidden();

    await page.goto("about:blank");
    await page.goto(`/runs/${entry.run_id}#replay`);
    await expect(play).toBeHidden();
  }
});

test("run pages and dialogs only show perfect jumps for Scroll", async ({
  page,
  request,
}) => {
  for (const style of ["normal", "scroll"]) {
    const response = await request.get(`/v1/runs?style=${style}&limit=1`);
    expect(response.ok()).toBeTruthy();
    const { runs }: Schemas["RecentRuns"] = await response.json();
    const run = runs[0];
    test.skip(!run, `No ${style} run available`);
    expect(run!.style).toBe(style);

    const scroll = style === "scroll";
    await page.goto(`/runs/${run!.run_id}`);
    const summary = page.getByRole("region", { name: "Run summary" });
    await expect(summary.getByText("Sync", { exact: true })).toBeVisible();
    await expect(summary.getByText("Perfs", { exact: true })).toHaveCount(
      scroll ? 1 : 0,
    );

    await page.goto(`/maps?run=${run!.run_id}`);
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByText(scroll ? "Sync / perfs" : "Sync", { exact: true }),
    ).toBeVisible();
    if (!scroll) await expect(dialog.getByText("Sync / perfs")).toHaveCount(0);
  }
});

test("a failed replay stays on its poster and can be retried", async ({
  page,
  request,
}) => {
  const [board, map] = await Promise.all([
    request.get(
      `/v1/maps/${encodeURIComponent(fixtureMap)}/leaderboard?style=normal&track=0`,
    ),
    request.get(`/v1/maps/${encodeURIComponent(fixtureMap)}`),
  ]);
  expect(board.ok()).toBeTruthy();
  expect(map.ok()).toBeTruthy();
  const { entries }: Schemas["Leaderboard"] = await board.json();
  const { viewer_file }: Schemas["MapDetail"] = await map.json();
  const entry = entries.find((run) => run.has_replay);
  test.skip(
    !entry || !viewer_file,
    "The test map needs a replay and a viewer file",
  );
  const detail = await request.get(`/v1/runs/${entry!.run_id}`);
  expect(detail.ok()).toBeTruthy();
  const { replay }: Schemas["RunDetail"] = await detail.json();
  expect(replay).toBeTruthy();

  let requests = 0;
  const pending = Promise.withResolvers<void>();
  await page.route(replay!.sjr_url, async (route) => {
    requests += 1;
    if (requests === 1) {
      await pending.promise;
      await route.abort("failed");
    } else {
      await route.fulfill({
        status: 503,
        headers: { "access-control-allow-origin": "*" },
      });
    }
  });

  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.goto(`/runs/${entry!.run_id}`);
  const player = page.locator("#replay");
  const play = player.getByRole("button", { name: "Watch replay" });
  await play.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 55));
  const scroll = await page.evaluate(() => window.scrollY);
  expect(scroll).toBeGreaterThan(0);
  const playColor = await play.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  const playHeight = (await play.boundingBox())!.height;
  await play.click();
  await expect(player.getByText("Loading the map")).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
  pending.resolve();

  const alert = player.getByRole("alert");
  const retry = player.getByRole("button", { name: "Retry replay" });
  const copy = player.getByRole("button", { name: "Copy error", exact: true });
  await expect(alert).toContainText(
    "A file needed for playback couldn’t be downloaded.",
  );
  await expect(alert).not.toContainText(`Run #${entry!.run_id}`);
  await expect(retry).toHaveCSS("background-color", playColor);
  expect((await retry.boundingBox())!.height).toBeLessThan(playHeight);
  expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
  await expect(player.locator(".lucide-circle-alert")).toHaveClass(
    /text-danger/,
  );
  await expect(retry).toBeFocused();
  await copy.click();
  await expect(player.getByRole("status")).toHaveText("Error details copied");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain(`Run: #${entry!.run_id}`);
  expect(copied).toContain(`Map: ${fixtureMap}`);
  expect(copied).toContain("Error: Couldn’t download the replay file.");
  expect(copied).toContain("Cause: TypeError: Failed to fetch");
  await expect(player.locator("canvas")).toHaveCount(0);
  await expect(
    page.locator("nextjs-portal").getByText("Failed to fetch"),
  ).toHaveCount(0);

  await retry.press("Enter");
  await expect(alert).toContainText("The viewer couldn’t start this replay.");
  await expect(alert).not.toContainText("503");
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, "writeText", {
      value: async () => {
        throw new Error("Clipboard blocked");
      },
    });
  });
  await copy.click();
  await expect(
    player.getByRole("textbox", { name: "Replay error details" }),
  ).toHaveValue(/The replay didn't load \(503\)/);
  expect(requests).toBe(2);
  expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
  await expect(page.getByRole("heading", { name: "Comments" })).toBeVisible();
});

test("map cards give fastest-run names room by omitting world-record gaps", async ({
  page,
}) => {
  await page.goto(`/maps?q=${encodeURIComponent(fixtureMap)}`);
  const tile = page.getByRole("article").filter({
    has: page.getByRole("heading", { name: fixtureMap, exact: true }),
  });
  const runs = tile.getByRole("list", { name: "Fastest runs" });
  await expect(runs.getByRole("listitem").nth(1)).toBeVisible();
  await expect(
    runs.locator('[data-tooltip="Gap to world record"]'),
  ).toHaveCount(0);
  await expect(tile.getByText("Your PB", { exact: true })).toBeVisible();
});

test("styles switch in place, and a run opens in a dialog without leaving the page", async ({
  page,
}) => {
  await page.goto(`/maps/${encodeURIComponent(fixtureMap)}`);
  await page.evaluate(() => {
    (window as { stillHere?: boolean }).stillHere = true;
  });
  const times = page.getByRole("table").getByRole("link", {
    name: /^\d+:?\d*\.\d{3}$/,
  });
  const dialog = page.getByRole("dialog");

  await page.getByRole("button", { name: /^Style/ }).click();
  await page
    .getByRole("menuitemradio", { name: "Sideways", exact: true })
    .click();
  await expect(page).toHaveURL(/style=sw/);
  await expect(page.getByRole("button", { name: /^Style/ })).toHaveText(
    /Sideways/,
  );

  await times.first().click();
  await expect(page).toHaveURL(/run=\d+/);
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page).not.toHaveURL(/run=/);
  await expect(page).toHaveURL(/style=sw/);

  // Following a link out of the dialog closes it, and the new page keeps its own Escape key.
  await times.first().click();
  // The player's link, not the footer's "Run page", which shows before the run has loaded.
  await dialog.locator('a[href^="/players/"]').click();
  await expect(page).toHaveURL(/\/players\/\d+$/);
  await expect(dialog).toBeHidden();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/players\/\d+$/);
  expect(
    await page.evaluate(() => (window as { stillHere?: boolean }).stillHere),
  ).toBe(true);
});

test("map tier choices stay named and selected after filtering", async ({
  page,
}) => {
  await page.goto("/maps");
  const all = page.getByRole("button", { name: "Filter by tier: All tiers" });
  await expect(all).toHaveText("All tiers");
  await all.click();
  const menu = page.getByRole("menu");
  const allTiers = menu.getByRole("menuitemradio", { name: /^All tiers/ });
  await expect(allTiers).toHaveAttribute("aria-checked", "true");
  await expect(allTiers).toHaveCSS("background-color", /\/ 0\.1\)$/);
  await expect(allTiers.locator(":scope > svg")).toBeVisible();
  await menu.getByRole("menuitemradio", { name: /^Tier 1\s+\d/ }).click();
  await expect(page).toHaveURL(/tier=1/);
  const tierOne = page.getByRole("button", { name: "Filter by tier: Tier 1" });
  await expect(tierOne).toHaveText("Tier 1");
  await tierOne.click();
  const selected = menu.getByRole("menuitemradio", { checked: true });
  await expect(selected).toHaveText(/Tier 1\s*\d+ maps?/);
  await expect(selected.locator(":scope > svg")).toBeVisible();
  await expect(allTiers.locator(":scope > svg")).toBeHidden();
  await allTiers.click();
  await expect(page).not.toHaveURL(/tier=/);
});

test("all style dropdowns place Autosync immediately after Normal", async ({
  page,
  request,
}) => {
  const ruleset = await request.get("/v1/ruleset");
  expect(ruleset.ok()).toBeTruthy();
  const { styles }: Schemas["Ruleset"] = await ruleset.json();
  test.skip(
    !styles.some(({ key }) => key === "autosync"),
    "The fixture has no Autosync style.",
  );
  const result = await request.get("/v1/runs?limit=1");
  expect(result.ok()).toBeTruthy();
  const { runs } = await result.json();
  const [{ map, player }] = runs;
  for (const path of [
    "/activity",
    "/leaderboards",
    "/maps",
    `/maps/${encodeURIComponent(map)}`,
    `/players/${player.steamid64}`,
  ]) {
    await page.goto(path);
    await page.getByRole("button", { name: /^Style / }).click();
    const options = page.getByRole("menu").getByRole("menuitemradio");
    const labels = (await options.allTextContents()).map((text) => text.trim());
    const normal = labels.indexOf("Normal");
    expect(normal, path).toBeGreaterThanOrEqual(0);
    expect(labels[normal + 1], path).toBe("Autosync");
  }
});

test("replay icons use rounded hover backgrounds with a softer tint on Maps", async ({
  page,
  request,
}) => {
  const [recent, records] = await Promise.all([
    request.get("/v1/runs?limit=25"),
    request.get("/v1/runs?records=true&limit=60"),
  ]);
  expect(recent.ok()).toBeTruthy();
  expect(records.ok()).toBeTruthy();
  const activityRuns: Schemas["RecentRuns"] = await recent.json();
  const homeRuns: Schemas["RecentRuns"] = await records.json();
  const paths = ["/maps"];
  if (activityRuns.runs.some(({ has_replay }) => has_replay))
    paths.push("/activity");
  if (latestPerMap(homeRuns.runs, 10).some(({ has_replay }) => has_replay))
    paths.push("/");
  for (const path of paths) {
    await page.goto(path);
    const replay = page.locator('[data-tooltip="Watch replay"]').first();
    await expect(replay).toHaveCSS("border-top-left-radius", "6px");
    await expect(replay).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await replay.hover();
    await expect(replay).toHaveCSS(
      "background-color",
      path === "/maps" ? /\/ 0\.55\)$/ : "rgb(46, 48, 54)",
    );
  }
});
