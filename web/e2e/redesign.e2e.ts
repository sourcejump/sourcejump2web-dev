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

test("the tablet header has a compact sections menu without social links", async ({
  page,
}) => {
  await page.setViewportSize({ width: 930, height: 680 });
  await page.goto("/players");
  const trigger = page.getByRole("button", { name: "Sections" });
  const menu = page.getByRole("menu");
  await trigger.press("Enter");
  await expect(menu).toBeVisible();
  await expect(menu).toHaveCSS("width", "240px");
  await expect(menu.getByRole("menuitem")).toHaveText([
    "Leaderboards",
    "Maps",
    "Players",
    "Badges",
    "Activity",
    "Servers",
    "Help",
    "Ruleset",
  ]);
  await expect(menu.getByRole("menuitem", { name: "Players" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    menu.getByRole("menuitem", { name: "Leaderboards" }),
  ).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "Maps" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();

  await page.setViewportSize({ width: 1024, height: 680 });
  await expect(trigger).toBeHidden();
  await expect(page.locator("#side-rail")).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Community" })
      .getByRole("link", { name: "Discord" }),
  ).toBeVisible();
});

test("community icons are centered in the responsive header", async ({
  page,
}) => {
  await page.goto("/players");
  const header = page.getByRole("banner");
  const trigger = header.getByRole("button", { name: "Sections" });
  const community = header.getByRole("navigation", { name: "Community" });
  for (const width of [320, 390, 640, 930]) {
    await page.setViewportSize({ width, height: 760 });
    const icons = community.getByRole("link");
    await expect(icons).toHaveCount(5);
    const instagram = community.getByRole("link", { name: "Instagram" });
    await instagram.hover();
    const [hoverBox, glyph] = await Promise.all([
      instagram.boundingBox(),
      instagram.locator("svg").boundingBox(),
    ]);
    expect(hoverBox!.x + hoverBox!.width / 2).toBeCloseTo(
      glyph!.x + glyph!.width / 2,
      0,
    );
    expect(hoverBox!.y + hoverBox!.height / 2).toBeCloseTo(
      glyph!.y + glyph!.height / 2,
      0,
    );
    const first = (await icons.first().boundingBox())!;
    const last = (await icons.last().boundingBox())!;
    const menu = (await trigger.boundingBox())!;
    expect((first.x + last.x + last.width) / 2).toBeCloseTo(width / 2, 0);
    if (width < 640) {
      expect(first.y).toBeGreaterThan(menu.y + menu.height);
    } else {
      expect(
        Math.abs(first.y + first.height / 2 - menu.y - menu.height / 2),
      ).toBeLessThan(1);
    }
    await expect(
      community.getByRole("link", { name: "Discord" }),
    ).toHaveAttribute("href", /^https:\/\/discord\.gg\//);
    expect(await page.locator("html").evaluate((el) => el.scrollWidth)).toBe(
      width,
    );
  }
  await trigger.click();
  await page.getByRole("menu").getByRole("menuitem", { name: "Maps" }).click();
  await expect(page).toHaveURL(/\/maps$/);
  await expect(community.getByRole("link", { name: "Discord" })).toBeVisible();
});
