import { expect, test } from "@playwright/test";

test("server cards share map hover with the background and leave the video at 16:9", async ({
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
  const play = await video
    .getByRole("button", { name: /^Play / })
    .boundingBox();
  expect(play!.width / play!.height).toBeCloseTo(16 / 9, 2);
  expect((await video.boundingBox())!.height).toBeGreaterThan(
    (await stack.boundingBox())!.height,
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

test("the homepage shows scrollable example channels above the sign-in and centers the mobile stats", async ({
  page,
}) => {
  await page.goto("/");
  const rail = page.locator("#side-rail");
  const streams = page.getByRole("region", { name: "Streaming now" });
  const railStreams = rail.getByRole("region", { name: "Streaming now" });
  await expect(railStreams).toBeVisible();
  const viewport = railStreams.getByRole("region", {
    name: "Example channels",
  });
  await expect(viewport.getByText("Copper Kestrel")).toBeVisible();
  await expect(viewport.getByRole("link")).toHaveCount(0);
  const avatarColors = await viewport
    .locator('li > span[aria-hidden="true"]')
    .evaluateAll((avatars) =>
      avatars.map((avatar) => getComputedStyle(avatar).backgroundColor),
    );
  expect(new Set(avatarColors).size).toBe(5);
  expect(await viewport.evaluate((el) => el.scrollHeight)).toBeGreaterThan(
    await viewport.evaluate((el) => el.clientHeight),
  );
  await viewport.focus();
  await viewport.press("End");
  await expect
    .poll(() => viewport.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  const signIn = rail.getByRole("link", { name: "Sign in with Steam" });
  const [listBox, signInBox] = await Promise.all([
    railStreams.boundingBox(),
    signIn.boundingBox(),
  ]);
  expect(signInBox!.y - listBox!.y - listBox!.height).toBeLessThan(45);

  await page.getByRole("link", { name: "Leaderboards", exact: true }).click();
  await expect(railStreams).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/");
  await expect(rail).toBeHidden();
  await expect(streams).toBeVisible();
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "Ruleset" })).toHaveCount(0);
  await expect(
    footer.getByRole("navigation", { name: "Community" }),
  ).toHaveCount(0);
  for (const metric of ["Players online", "Servers up", "Runs", "Records"]) {
    await expect(footer.getByText(metric, { exact: true })).toBeVisible();
  }
  const metrics = await footer.getByRole("list").boundingBox();
  expect(metrics!.x + metrics!.width / 2).toBeCloseTo(160, 0);
});
