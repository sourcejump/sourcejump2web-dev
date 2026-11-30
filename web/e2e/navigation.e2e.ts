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

// The local seed has Sideways runs on bhop_forest; previews can supply another map with Sideways runs.
test("styles switch in place, and a run opens in a dialog without leaving the page", async ({
  page,
}) => {
  const map = process.env.SJ_E2E_MAP ?? "bhop_forest";
  await page.goto(`/maps/${encodeURIComponent(map)}`);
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

test("the desktop rail and status bar stay fixed across routes", async ({
  page,
}) => {
  for (const route of ["/", "/maps", "/players"]) {
    await page.goto(route);
    const rail = page.locator("#side-rail");
    const footer = page.getByRole("contentinfo");
    await expect(rail).toBeVisible();
    await expect(
      rail.getByRole("link", { name: "SourceJump home" }),
    ).toHaveAttribute("href", "/");
    await expect(rail).toHaveCSS("position", "fixed");
    await expect(footer.getByRole("link", { name: "Ruleset" })).toBeVisible();
    await expect(footer).toHaveCSS("position", "fixed");
    const footerBox = (await footer.boundingBox())!;
    expect(footerBox.y + footerBox.height).toBe(page.viewportSize()?.height);
    await page.evaluate(() => scrollTo(0, 400));
    expect((await rail.boundingBox())!.y).toBe(0);
  }
});
