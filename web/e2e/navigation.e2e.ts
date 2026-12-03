// Moving between pages swaps the content in place: no full page load, and the header stays.
import { expect, test } from "@playwright/test";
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
  await expect(dialog.getByTitle("Lead over second place")).toHaveClass(
    /text-success/,
  );
  await expect(dialog.getByTitle("Lead over second place")).toHaveText(
    /^\(−.*\)$/,
  );
  const map = dialog.getByRole("link", { name: "View map" });
  const run = dialog.getByRole("link", { name: "Run page" });
  expect((await map.boundingBox())!.x).toBeLessThan(
    (await run.boundingBox())!.x,
  );
  await run.click();
  await expect(page.getByTitle("Lead over second place")).toHaveClass(
    /text-success/,
  );

  await page.goto(`/maps?run=${second.run_id}`);
  await expect(
    dialog.getByText(formatTime(second.time), { exact: true }),
  ).toHaveClass("text-text");
  await expect(dialog.getByTitle("Gap to world record")).toHaveClass(
    /text-danger/,
  );
  await expect(dialog.getByTitle("Gap to world record")).toHaveText(
    /^\(\+.*\)$/,
  );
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
  await expect(runs.getByTitle("Gap to world record")).toHaveCount(0);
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
  await expect(allTiers).toHaveClass(/aria-checked:bg-text\/8/);
  await menu.getByRole("menuitemradio", { name: /^Tier 1\s+\d/ }).click();
  await expect(page).toHaveURL(/tier=1/);
  const tierOne = page.getByRole("button", { name: "Filter by tier: Tier 1" });
  await expect(tierOne).toHaveText("Tier 1");
  await tierOne.click();
  await expect(menu.getByRole("menuitemradio", { checked: true })).toHaveText(
    /Tier 1\s*\d+ maps?/,
  );
  await allTiers.click();
  await expect(page).not.toHaveURL(/tier=/);
});
