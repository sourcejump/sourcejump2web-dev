import { expect, test } from "@playwright/test";

test("server cards share map hover and end level with the compact desktop video", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await expect(
    page
      .getByRole("region", { name: "New to bhop?" })
      .getByRole("link", { name: "Read the beginner guide" }),
  ).toHaveAttribute("href", "/help");
  const stack = page.getByRole("region", { name: "Servers", exact: true });
  const cards = stack.getByRole("listitem");
  await expect(cards).toHaveCount(3);

  const mapLink = page.getByRole("link").filter({ hasText: /^bhop_/ });
  const card = cards
    .filter({ has: page.getByRole("button", { name: /see who's playing/i }) })
    .filter({ has: mapLink })
    .first();
  const background = card.locator('a[aria-hidden="true"][href^="/maps/"]');
  const map = card
    .getByRole("link")
    .filter({ hasText: /^bhop_/ })
    .first();
  const join = card.getByRole("link", { name: /^Join / });
  const players = card.getByRole("button", { name: /see who's playing/i });
  const copy = card.getByRole("button", { name: /^Copy / });
  const address = (await copy.getAttribute("aria-label"))!.slice(
    "Copy ".length,
  );
  await copy.click();
  await expect(card.getByRole("status")).toHaveText("Address copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    address,
  );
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
  expect(play!.height).toBeGreaterThan(250);
  expect(play!.height).toBeLessThan((play!.width * 9) / 16);
  const videoBox = (await video.boundingBox())!;
  const stackBox = (await stack.boundingBox())!;
  expect(stackBox.y + stackBox.height).toBeCloseTo(
    videoBox.y + videoBox.height,
    0,
  );
  const ladder = (await page
    .getByRole("region", { name: "Top players" })
    .boundingBox())!;
  expect(ladder.y - stackBox.y - stackBox.height).toBeCloseTo(24, 0);

  await page.setViewportSize({ width: 1920, height: 1080 });
  const widePlayer = (await video
    .getByRole("button", { name: /^Play / })
    .boundingBox())!;
  expect(widePlayer.height / ((widePlayer.width * 9) / 16)).toBeGreaterThan(
    0.75,
  );
  await expect
    .poll(async () => {
      const [wideStack, wideLadder] = await Promise.all([
        stack.boundingBox(),
        page.getByRole("region", { name: "Top players" }).boundingBox(),
      ]);
      return wideLadder!.y - wideStack!.y - wideStack!.height;
    })
    .toBeCloseTo(24, 0);
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.route("**/v1/servers/*/*/players", (route) =>
    route.fulfill({ json: { players: [] } }),
  );
  await players.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await background.click({ position: { x: 4, y: 4 } });
  await expect(page).toHaveURL(/\/maps\//);
});

test("the sidebar keeps scrollable example channels above sign-in and centers the mobile stats", async ({
  page,
}) => {
  await page.goto("/");
  const rail = page.locator("#side-rail");
  const wordmark = (await rail
    .getByRole("link", { name: "SourceJump home" })
    .boundingBox())!;
  const sidebar = (await rail.boundingBox())!;
  expect(wordmark.x + wordmark.width / 2).toBeCloseTo(
    sidebar.x + (sidebar.width - 1) / 2,
    0,
  );
  const streams = page.getByRole("region", { name: "Streaming now" });
  const railStreams = rail.getByRole("region", { name: "Streaming now" });
  await expect(railStreams).toBeVisible();
  const viewport = railStreams.getByRole("region", {
    name: "Example channels",
  });
  await expect(viewport.getByText("Streamer1")).toBeVisible();
  await expect(viewport.getByRole("listitem")).toHaveCount(5);
  for (let number = 1; number <= 5; number++) {
    const row = viewport.getByRole("listitem").nth(number - 1);
    await expect(
      row.getByText(`Streamer${number}`, { exact: true }),
    ).toBeAttached();
    await expect(row.getByText(/^(CS: Source|Momentum Mod)$/)).toBeAttached();
  }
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
  expect(
    await viewport.evaluate(
      (el) => getComputedStyle(el, "::-webkit-scrollbar").width,
    ),
  ).toBe("5px");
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

  const desktopFooter = page.getByRole("contentinfo");
  await expect(
    desktopFooter.getByText("playing", { exact: true }),
  ).toBeVisible();
  await expect(
    desktopFooter.getByText("servers online", { exact: true }),
  ).toBeVisible();

  const serverMetric = desktopFooter
    .getByRole("listitem")
    .filter({ hasText: /servers online/i });
  const square = serverMetric.locator('[aria-hidden="true"]');
  await expect(square).toBeVisible();
  await expect(square).toHaveCSS("border-radius", "0px");
  await expect(square).toHaveCSS("width", "6px");
  await expect(square).toHaveCSS("height", "6px");

  const railToggle = rail.getByRole("button", { name: "Toggle side panel" });
  await railToggle.click();
  await expect(streams).toHaveCount(0);
  await railToggle.click();
  await expect(railStreams).toBeVisible();
  await page.getByRole("link", { name: "Leaderboards", exact: true }).click();
  await expect(page).toHaveURL(/\/leaderboards/);
  await expect(railStreams).toBeVisible();
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/");
  await expect(rail).toBeHidden();
  await expect(streams).toBeVisible();
  const mobileVideo = page.getByRole("region", { name: "Latest video" });
  const play = (await mobileVideo
    .getByRole("button", { name: /^Play / })
    .boundingBox())!;
  expect(play.width / play.height).toBeCloseTo(16 / 9, 2);
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "Ruleset" })).toHaveCount(0);
  await expect(
    footer.getByRole("navigation", { name: "Community" }),
  ).toHaveCount(0);
  for (const metric of ["Playing", "Servers online", "Runs", "Records"]) {
    await expect(footer.getByText(metric, { exact: true })).toBeVisible();
  }
  await expect(square).toBeVisible();
  await expect(footer).toHaveCSS("height", "56px");
  const metrics = (await footer.getByRole("list").boundingBox())!;
  const footerBox = (await footer.boundingBox())!;
  expect(metrics.x + metrics.width / 2).toBeCloseTo(160, 0);
  expect(metrics.y - footerBox.y).toBeGreaterThanOrEqual(8);
  expect(
    footerBox.y + footerBox.height - metrics.y - metrics.height,
  ).toBeGreaterThanOrEqual(8);
  const metricsAtMobile = footer.getByRole("listitem");
  const widths = await metricsAtMobile.evaluateAll((items) =>
    items.map((item) => item.getBoundingClientRect().width),
  );
  expect(new Set(widths).size).toBe(1);
  const bottomPadding = await page
    .getByRole("main")
    .evaluate((main) => getComputedStyle(main.parentElement!).paddingBottom);
  expect(bottomPadding).toBe("56px");
});
