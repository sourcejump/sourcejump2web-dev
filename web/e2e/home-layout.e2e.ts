import { expect, test } from "@playwright/test";

test("server cards share map hover with the background and align with the video", async ({
  page,
}) => {
  await page.goto("/");
  const stack = page.getByRole("region", { name: "Servers", exact: true });
  const cards = stack.getByRole("listitem");
  await expect(cards).toHaveCount(3);

  const card = cards
    .filter({ has: page.getByRole("button", { name: /see who's playing/i }) })
    .first();
  const background = card.locator('a[aria-hidden="true"][href^="/maps/"]');
  const map = card
    .getByRole("link")
    .filter({ hasText: /^bhop_/ })
    .first();
  const join = card.getByRole("link", { name: /^Join / });
  const players = card.getByRole("button", { name: /see who's playing/i });
  await join.hover();
  const idleColor = await map.evaluate((link) => getComputedStyle(link).color);
  await background.hover({ position: { x: 4, y: 4 } });
  await expect
    .poll(() => map.evaluate((link) => getComputedStyle(link).color))
    .not.toBe(idleColor);
  await players.hover();
  await expect(map).toHaveCSS("color", idleColor);
  await map.hover();
  await expect
    .poll(() => map.evaluate((link) => getComputedStyle(link).color))
    .not.toBe(idleColor);
  await join.hover();
  await expect(map).toHaveCSS("color", idleColor);
  await expect(join).toHaveAttribute("href", /^steam:\/\/connect\//);

  const video = page.getByRole("region", { name: "Latest video" });
  expect((await video.boundingBox())?.height).toBe(
    (await stack.boundingBox())?.height,
  );
  expect((await cards.first().boundingBox())?.height).toBe(96);

  await page.route("**/v1/servers/*/*/players", (route) =>
    route.fulfill({ json: { players: [] } }),
  );
  await players.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await background.click({ position: { x: 4, y: 4 } });
  await expect(page).toHaveURL(/\/maps\//);
});

test("Twitch is in the desktop rail and mobile footer omits duplicate links", async ({
  page,
}) => {
  await page.goto("/?twitch=demo");
  const rail = page.locator("#side-rail");
  const streams = page.getByRole("region", { name: "Live bhop on Twitch" });
  await expect(
    rail.getByRole("region", { name: "Live bhop on Twitch" }),
  ).toBeVisible();
  await expect(
    streams.getByRole("link", { name: /x_bhop.*132 viewers/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("contentinfo").getByRole("link", { name: "Ruleset" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(rail).toBeHidden();
  await expect(streams).toBeVisible();
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "Ruleset" })).toHaveCount(0);
  await expect(
    footer.getByRole("navigation", { name: "Community" }),
  ).toHaveCount(0);
});
