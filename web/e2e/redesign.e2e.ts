// The redesigned navigation works on a phone and preserves the chosen rail width on desktop.
import { expect, test } from "@playwright/test";

test("restores the collapsed rail and keeps the active section accessible", async ({
  page,
}) => {
  await page.goto("/leaderboards");
  const rail = page.locator("#side-rail");
  const toggle = page.getByRole("button", { name: "Toggle side panel" });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(
    rail.getByRole("link", { name: "Leaderboards" }),
  ).toHaveAttribute("aria-current", "page");

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(rail).toHaveCSS("width", "64px");
  await page.reload();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(rail).toHaveCSS("width", "64px");
  await toggle.click();
  await expect(rail).toHaveCSS("width", "240px");
});

test("search stays accessible in both responsive layouts", async ({ page }) => {
  await page.goto("/leaderboards");
  const search = page.getByRole("combobox", { name: "Search players or maps" });
  await page.keyboard.press("/");
  await expect(search).toBeFocused();
  await page.getByRole("button", { name: "Close the search" }).click();
  await expect(search).toBeHidden();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Search players and maps" }).click();
  await expect(search).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(search).toBeHidden();
});
