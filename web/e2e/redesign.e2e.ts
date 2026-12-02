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

test("keeps mobile navigation and Help reachable above the status bar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/leaderboards");
  await expect(page.locator("#side-rail")).toBeHidden();
  await page.getByRole("button", { name: "Sections" }).click();
  const sections = page.getByRole("menu");
  await expect(
    sections.getByRole("menuitem", { name: "Ruleset" }),
  ).toBeVisible();
  await expect(
    sections.getByRole("menuitem", { name: "Leaderboards" }),
  ).toHaveAttribute("aria-current", "page");
  await sections.getByRole("menuitem", { name: "Help" }).click();
  await expect(page).toHaveURL(/\/help$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );

  await page.setViewportSize({ width: 320, height: 720 });
  const footer = page.getByRole("contentinfo");
  await expect(footer).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.getByRole("button", { name: "Sections" }).click();
  await expect(
    page.getByRole("menu").getByRole("menuitem", { name: "Ruleset" }),
  ).toBeVisible();
});
