// Moving between pages swaps the content in place: no full page load, and the header stays.
import { expect, test } from "@playwright/test";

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
  await expect(allTiers).toHaveCSS(
    "background-color",
    "rgba(61, 139, 255, 0.12)",
  );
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
