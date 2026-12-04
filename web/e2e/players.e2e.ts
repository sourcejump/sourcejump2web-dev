import { expect, test, type APIRequestContext } from "@playwright/test";
import type { Schemas } from "../src/api/client";
import { formatTime } from "../src/features/runs/time";

test("latest map and time have independent hover targets", async ({ page }) => {
  await page.goto("/players");
  const table = page.getByRole("table", {
    name: "Players and their latest runs",
  });
  const row = table.getByRole("row").nth(1);
  const profile = row.locator('a[href^="/players/"]');
  const map = row.locator('a[href^="/maps/"]');
  const time = row.locator('a[href^="/runs/"]');
  const base = await profile.evaluate((el) => getComputedStyle(el).color);
  await profile.hover();
  await expect(profile).toHaveCSS("color", "rgb(61, 139, 255)");
  const highlight = await row.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  await map.hover({ position: { x: 1, y: 6 } });
  await expect(map).toHaveCSS("color", "rgb(61, 139, 255)");
  await expect(profile).toHaveCSS("color", base);
  await expect(row).toHaveCSS("background-color", highlight);
  await time.hover({ position: { x: 1, y: 6 } });
  await expect(time).toHaveCSS("text-decoration-line", "underline");
  await expect(profile).toHaveCSS("color", base);
  await expect(row).toHaveCSS("background-color", highlight);
});

test("the directory fits its desktop columns without horizontal scrolling", async ({
  page,
}) => {
  await page.goto("/players");
  const table = page.getByRole("table", {
    name: "Players and their latest runs",
  });
  const scroller = table.locator("..");
  const counts = table.getByText(/^\d+ runs?$/, { exact: true });
  for (const width of [768, 1042, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(
      table.getByRole("columnheader", { name: "Last active" }),
    ).toBeVisible();
    await expect
      .poll(() => scroller.evaluate((el) => el.scrollWidth - el.clientWidth))
      .toBe(0);
    await expect(counts.first()).toBeVisible();
    expect(
      await counts.evaluateAll((nodes) =>
        nodes.every(
          (node) =>
            node.scrollWidth <= node.clientWidth &&
            node.getBoundingClientRect().right <=
              node.closest("td")!.getBoundingClientRect().right,
        ),
      ),
    ).toBeTruthy();
  }
  const history = page.getByRole("region", { name: "Player history" });
  const directory = page.getByRole("region", { name: "Player directory" });
  expect((await history.boundingBox())?.width).toBe(
    (await directory.boundingBox())?.width,
  );
});

test("player history is visible on a phone and the directory fits beside the latest runs", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/players");

  const directory = page.getByRole("region", { name: "Player directory" });
  const table = directory.getByRole("table");
  const scroller = table.locator("..");
  await expect(table).toBeVisible();
  expect(await scroller.evaluate((el) => el.scrollWidth)).toBe(
    await scroller.evaluate((el) => el.clientWidth),
  );
  await expect(
    table.getByRole("columnheader", { name: "Last 30 days" }),
  ).toBeHidden();

  const history = page.getByRole("region", { name: "Player history" });
  await expect(history).toBeVisible();
  const range = history.getByRole("group", { name: "Player history range" });
  await expect(range.getByRole("button", { name: "All time" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await range.getByRole("button", { name: "Month" }).click();
  await expect(range.getByRole("button", { name: "Month" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const plot = history.getByRole("img", { name: /Cumulative players/ });
  await expect(plot).toBeVisible();
  await plot.focus();
  const point = history.locator("p[aria-live]");
  const latest = await point.textContent();
  await plot.press("Home");
  await expect(point).not.toHaveText(latest ?? "");

  const run = table.locator('a[href^="/runs/"]').first();
  await expect(run).toContainText(/\d+\.\d{3}/);
  await run.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(/\/players\?run=\d+/);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("mobile latest runs put the map over a single line of run details", async ({
  page,
}) => {
  await page.setViewportSize({ width: 466, height: 900 });
  await page.goto("/players");
  const table = page.getByRole("table", {
    name: "Players and their latest runs",
  });
  const row = table.getByRole("row").nth(1);
  const map = row.locator('a[href^="/maps/"]');
  const time = row.locator('a[href^="/runs/"]');
  const details = time.locator("..");
  const style = details.locator(":scope > span").last();
  await expect(style).toBeVisible();
  const [mapBox, timeBox, styleBox] = await Promise.all([
    map.boundingBox(),
    time.boundingBox(),
    style.boundingBox(),
  ]);
  expect(timeBox!.y).toBeGreaterThan(mapBox!.y);
  expect(styleBox!.x).toBeGreaterThan(timeBox!.x);
  expect(
    Math.abs(
      styleBox!.y + styleBox!.height / 2 - timeBox!.y - timeBox!.height / 2,
    ),
  ).toBeLessThan(3);
  const tier = row.locator('[data-tooltip^="Tier "]');
  if (await tier.count()) {
    await expect(tier).toBeVisible();
    const tierBox = (await tier.boundingBox())!;
    expect(tierBox.x).toBeLessThan(mapBox!.x);
  }
});

test("short and longer searches return literal name matches", async ({
  page,
}) => {
  await page.goto("/players");
  const directory = page.getByRole("region", { name: "Player directory" });
  const search = directory.getByRole("searchbox", { name: "Search players" });
  const names = directory
    .getByRole("table")
    .locator('a[href^="/players/"] span.truncate[data-tooltip]');
  for (const query of ["a", "sam"]) {
    await search.fill(query);
    await expect(page).toHaveURL(new RegExp(`/players\\?q=${query}$`));
    await expect(names.first()).toBeVisible();
    expect(
      (await names.allTextContents()).every((name) =>
        name.toLowerCase().includes(query),
      ),
    ).toBe(true);
  }
});

test("a current world record puts its lead inside the WR badge", async ({
  page,
}) => {
  await page.goto("/players");
  const table = page.getByRole("table", {
    name: "Players and their latest runs",
  });
  const badge = table
    .locator('[data-tooltip="Lead over second place"]:visible')
    .first();
  await expect(badge).toHaveText(/^WR\s*−\d/);
  await expect(badge).toHaveClass(/\btext-accent\b/);
});

test("the directory shows and opens the latest finish even when it missed the PB", async ({
  page,
  request,
}) => {
  const response = await request.get("/v1/players");
  expect(response.ok()).toBeTruthy();
  const { players }: Schemas["PlayerList"] = await response.json();
  const player = players.find((item) => item.latest_run?.placement === null);
  if (!player?.latest_run) throw new Error("Expected a non-PB latest run");
  const latest = player.latest_run;

  await page.goto("/players");
  const table = page.getByRole("table", {
    name: "Players and their latest runs",
  });
  await expect(
    table.getByRole("columnheader", { name: /Latest run/ }),
  ).toBeVisible();
  await expect(
    table.locator('[data-tooltip="Gap to world record"]'),
  ).toHaveCount(0);
  const row = table.getByRole("row").filter({
    has: page.locator(`a[href="/players/${player.steamid64}"]`),
  });
  const run = row.locator('a[href^="/runs/"]');
  await expect(run).toHaveAttribute("href", `/runs/${latest.run_id}`);
  await expect(
    run
      .getByText(formatTime(latest.time), { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await expect(row.locator("time:visible")).toHaveAttribute(
    "datetime",
    latest.finished_at,
  );
  await run.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`[?&]run=${latest.run_id}$`));
  await expect(
    page.getByRole("dialog").getByText("Not a personal best"),
  ).toBeVisible();
});

test("player pagination replaces the page and restores earlier rows", async ({
  page,
}) => {
  await page.goto("/players");
  const table = page.getByRole("table", {
    name: "Players and their latest runs",
  });
  await expect(table).toBeVisible();
  const pager = page.getByRole("navigation", { name: "Pages", exact: true });
  const second = pager.getByRole("link", { name: "2", exact: true });
  test.skip(
    (await second.count()) === 0,
    "The API fixture has only one page of active players.",
  );
  const players = table.locator('a[href^="/players/"]');
  const original = await players.evaluateAll((links) =>
    links.map((link) => link.getAttribute("href")),
  );

  await second.click();
  await expect(page).toHaveURL(/\/players\?page=2$/);
  await expect(second).toHaveAttribute("aria-current", "page");
  const more = await players.evaluateAll((links) =>
    links.map((link) => link.getAttribute("href")),
  );
  expect(more.length).toBeGreaterThan(0);
  expect(more.every((href) => !original.includes(href))).toBe(true);

  const first = pager.getByRole("link", { name: "1", exact: true });
  await first.click();
  await expect(first).toHaveAttribute("aria-current", "page");
  expect(
    await players.evaluateAll((links) =>
      links.map((link) => link.getAttribute("href")),
    ),
  ).toEqual(original);
});

test("typing a SteamID searches live and keeps the selected player history range", async ({
  page,
}) => {
  await page.goto("/players");
  const directory = page.getByRole("region", { name: "Player directory" });
  const profiles = directory.getByRole("table").locator('a[href^="/players/"]');
  const profile = await profiles.first().getAttribute("href");
  if (!profile) throw new Error("No profile link in the player directory");
  const steamId = profile.split("/").at(-1)!;

  const search = directory.getByRole("searchbox", { name: "Search players" });
  const history = page.getByRole("region", { name: "Player history" });
  const month = history.getByRole("button", { name: "Month" });
  await month.click();
  await expect(month).toHaveAttribute("aria-pressed", "true");
  await search.pressSequentially(steamId, { delay: 25 });
  await expect(page).toHaveURL(new RegExp(`[?&]q=${steamId}`));
  await expect(profiles).toHaveCount(1);
  await expect(history).toBeVisible();
  await expect(month).toHaveAttribute("aria-pressed", "true");
  await expect(profiles.first()).toHaveAttribute("href", profile);
  await profiles.first().click();
  await expect(page).toHaveURL(new RegExp(`/players/${steamId}$`));
});

test("profiles fit narrow screens and show a full, keyboard-accessible activity year", async ({
  page,
  request,
}) => {
  const response = await request.get("/v1/players");
  expect(response.ok()).toBeTruthy();
  const { players }: Schemas["PlayerList"] = await response.json();
  const player = players[0];
  if (!player) throw new Error("No player available for the profile test");

  const profileResponse = await request.get(`/v1/players/${player.steamid64}`);
  expect(profileResponse.ok()).toBeTruthy();
  const profile: Schemas["PlayerProfile"] = await profileResponse.json();
  expect(profile.activity.length).toBeGreaterThan(0);

  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto(`/players/${player.steamid64}`);
  const activity = page.getByRole("region", { name: "Run activity" });
  const progress = page.getByRole("region", { name: "Map progress" });
  await expect(page.getByText("Maps completed", { exact: true })).toBeVisible();
  const title = page.getByRole("heading", { level: 1, name: player.name });
  const bests = page.getByRole("region", { name: "Personal bests" });
  await expect(title).toBeVisible();
  const featuredRank = Math.min(
    ...profile.styles.flatMap(({ personal_bests }) =>
      personal_bests.flatMap(({ legacy, rank }) =>
        !legacy && rank != null ? [rank] : [],
      ),
    ),
  );
  if (Number.isFinite(featuredRank)) {
    const featured = page
      .getByText("Featured PB", { exact: true })
      .locator("..");
    const rank = featured.getByText(`#${featuredRank}`, { exact: true });
    await expect(rank).toBeVisible();
    const colors = ["text-gold", "text-silver", "text-bronze"];
    await expect(rank).toHaveClass(
      colors[featuredRank - 1] ?? "text-text-muted",
    );
  }
  await expect(activity).toBeVisible();
  await expect(progress).toBeVisible();
  await expect(bests).toBeVisible();
  expect((await activity.boundingBox())!.y).toBeLessThan(
    (await bests.boundingBox())!.y,
  );
  expect((await progress.boundingBox())!.y).toBeLessThan(
    (await bests.boundingBox())!.y,
  );

  const days = activity
    .getByRole("group", { name: /Daily runs/ })
    .getByRole("button");
  await expect(days).toHaveCount(profile.activity.length);
  await expect(days.last()).toBeInViewport();
  const yearlyTotal = await days.evaluateAll((bars) =>
    bars.reduce((total, bar) => {
      const count = bar
        .getAttribute("aria-label")
        ?.match(/: ([\d,]+) runs?$/)?.[1];
      if (!count) throw new Error("Activity day has no run count");
      return total + Number(count.replaceAll(",", ""));
    }, 0),
  );
  expect(yearlyTotal).toBe(
    profile.activity.reduce((total, count) => total + count, 0),
  );
  await days.last().focus();
  await days.last().press("ArrowLeft");
  await expect(days.nth(-8)).toBeFocused();
  await expect(days.nth(-8)).toHaveAttribute("aria-haspopup", "dialog");
  const selectedLabel = (await days.nth(-8).getAttribute("aria-label"))!;
  const tooltip = page.getByRole("tooltip");
  await expect(activity.getByRole("paragraph")).toHaveText(selectedLabel);
  await expect(tooltip).toHaveText(selectedLabel);
  await days.nth(-8).press("Escape");
  await expect(tooltip).toBeHidden();

  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() =>
        title.evaluate((element) => {
          const text = document.createRange();
          text.selectNodeContents(element);
          const textBox = text.getBoundingClientRect();
          const headingBox = element.getBoundingClientRect();
          return (
            textBox.left >= headingBox.left &&
            textBox.right <= headingBox.right &&
            textBox.bottom <= headingBox.bottom
          );
        }),
      )
      .toBe(true);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        ),
      )
      .toBe(true);
    await expect
      .poll(() =>
        title.evaluate((name) => {
          const flag = name.parentElement?.querySelector('[role="img"]');
          if (!flag) throw new Error("Profile country flag is missing");
          const nameBox = name.getBoundingClientRect();
          const flagBox = flag.getBoundingClientRect();
          return Math.abs(
            nameBox.y + nameBox.height / 2 - flagBox.y - flagBox.height / 2,
          );
        }),
      )
      .toBeLessThanOrEqual(2);
    await expect(activity).toBeVisible();
    await expect(days.last()).toBeVisible();
    const time = bests.getByRole("columnheader", { name: "Time" });
    if (await time.count()) {
      await expect(time).toBeVisible();
      expect((await time.boundingBox())!.x).toBeLessThan(width - 36);
    }
  }

  const selectedStyle = progress.getByRole("button", { pressed: true });
  if (await selectedStyle.count()) {
    const original = await selectedStyle.evaluate((button) => {
      const style = getComputedStyle(button);
      return { color: style.color, background: style.backgroundColor };
    });
    await selectedStyle.hover();
    await expect(selectedStyle).toHaveCSS("color", original.color);
    await expect(selectedStyle).toHaveCSS(
      "background-color",
      original.background,
    );
  }

  const day = days.last();
  await day.hover();
  const hoveredLabel = (await day.getAttribute("aria-label"))!;
  await expect(tooltip).toHaveText(hoveredLabel);
  await expect(activity.getByRole("paragraph")).toHaveText(hoveredLabel);
  await expect(day).toHaveCSS("border-top-left-radius", "2px");
  const dayBox = (await day.boundingBox())!;
  const tipBox = (await tooltip.boundingBox())!;
  expect(tipBox.y + tipBox.height).toBeLessThan(dayBox.y);
  await page.mouse.move(0, 0);
  await expect(tooltip).toBeHidden();

  const activityBottom = async () => {
    const box = (await activity.boundingBox())!;
    return box.y + box.height;
  };
  const progressBottom = async () => {
    const box = (await progress.boundingBox())!;
    return box.y + box.height;
  };
  expect(await progressBottom()).toBeCloseTo(await activityBottom(), 0);
  const tiers = progress.getByRole("table");
  if (await tiers.count()) {
    const scrollArea = tiers.locator("..");
    await tiers.locator("tbody").evaluate((body) => {
      const row = body.lastElementChild!;
      body.append(...Array.from({ length: 10 }, () => row.cloneNode(true)));
    });
    expect(await progressBottom()).toBeCloseTo(await activityBottom(), 0);
    expect(
      await scrollArea.evaluate((area) => area.scrollHeight),
    ).toBeGreaterThan(await scrollArea.evaluate((area) => area.clientHeight));
    await tiers.getByRole("row").last().scrollIntoViewIfNeeded();
    expect(await scrollArea.evaluate((area) => area.scrollLeft)).toBe(0);
    expect(await scrollArea.evaluate((area) => area.scrollTop)).toBeGreaterThan(
      0,
    );
  }
});

test("activity opens and caches a day's runs with placement and record gaps", async ({
  page,
  request,
}) => {
  const response = await request.get("/v1/players");
  const { players }: Schemas["PlayerList"] = await response.json();
  const player = players[0];
  if (!player) throw new Error("No player available for the activity test");

  let requestedDay: string | null = null;
  let dayRequests = 0;
  const pending = Promise.withResolvers<void>();
  await page.route(
    `**/v1/players/${player.steamid64}/runs/by-day?**`,
    async (route) => {
      dayRequests += 1;
      requestedDay = new URL(route.request().url()).searchParams.get("day");
      const runs: Schemas["PlayerDayRun"][] = [
        {
          run_id: 9001,
          map: "bhop_test_day",
          style: "normal",
          track: 0,
          time: 12.5,
          world_record: true,
          placement: 1,
          current_record_time: null,
          finished_at: `${requestedDay}T18:12:00Z`,
        },
        {
          run_id: 9002,
          map: "bhop_test_bonus",
          style: "autosync",
          track: 2,
          time: 23,
          world_record: false,
          placement: 7,
          current_record_time: 22,
          finished_at: `${requestedDay}T10:00:00Z`,
        },
      ];
      const detail = runs[0]!;
      await pending.promise;
      await route.fulfill({
        json: [
          ...runs,
          ...Array.from({ length: 12 }, (_, index) => ({
            ...detail,
            run_id: 9010 + index,
            map: `bhop_test_extra_${index}`,
            placement: null,
            current_record_time: null,
            world_record: false,
          })),
        ],
      });
    },
  );
  await page.route("**/v1/maps/bhop_test_day/leaderboard?**", (route) => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.get("style")).toBe("normal");
    expect(params.get("track")).toBe("0");
    expect(params.get("limit")).toBe("2");
    return route.fulfill({
      json: {
        entries: [
          { rank: 1, time: 12.5 },
          { rank: 2, time: 14 },
        ],
      },
    });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/players/${player.steamid64}`);
  await expect(page.getByRole("list", { name: "Profile badges" })).toHaveCount(
    0,
  );
  const activity = page.getByRole("region", { name: "Run activity" });
  const day = activity
    .getByRole("button", { name: /: [1-9][\d,]* runs?$/ })
    .last();
  const label = (await day.getAttribute("aria-label"))!;
  const displayDate = label.slice(0, label.indexOf(":"));
  await day.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const heading = dialog.getByRole("heading");
  const close = dialog.getByRole("button", { name: "Close" });
  await expect(heading).toContainText(displayDate);
  const loading = dialog.getByRole("status");
  await expect(loading.getByText("Loading runs…")).toBeVisible();
  await expect(loading.locator("svg")).toHaveClass(/animate-spin/);
  await expect(
    loading.locator("span.motion-safe\\:motion-skeleton").first(),
  ).toBeVisible();
  pending.resolve();
  await expect(dialog.getByRole("listitem")).toHaveCount(14);
  await expect(
    dialog.getByRole("link", { name: /View world record on bhop_test_day/ }),
  ).toHaveAttribute("href", "/runs/9001");
  await expect(dialog.getByText("Autosync · Bonus 2")).toBeVisible();
  await expect(dialog.getByLabel("Placement 1")).toBeVisible();
  await expect(dialog.getByText("#7", { exact: true })).toBeVisible();
  const record = dialog.getByRole("link", {
    name: /View world record on bhop_test_day/,
  });
  const mapLink = dialog.getByRole("link", {
    name: "bhop_test_day",
    exact: true,
  });
  const card = dialog.getByRole("listitem").filter({
    has: page.getByRole("link", { name: /View world record on bhop_test_day/ }),
  });
  const recordTime = card.getByText("12.500", { exact: true });
  await expect(mapLink).toHaveAttribute(
    "href",
    "/maps/bhop_test_day?style=normal",
  );
  await record.hover({ position: { x: 4, y: 4 } });
  await expect(recordTime).toHaveCSS("text-decoration-line", "underline");
  await mapLink.hover();
  await expect(mapLink).toHaveCSS("text-decoration-line", "none");
  await expect(recordTime).toHaveCSS("text-decoration-line", "none");
  await expect(
    dialog.getByRole("img", { name: "World record when set" }),
  ).toBeVisible();
  await expect(dialog.getByLabel("−1.500 against second place")).toHaveText(
    "−1.500",
  );
  await expect(dialog.getByText("+1.000", { exact: true })).toBeVisible();
  expect(requestedDay).toBe(
    new Date(`${displayDate} UTC`).toISOString().slice(0, 10),
  );
  const startY = (await heading.boundingBox())!.y;
  const closeY = (await close.boundingBox())!.y;
  await dialog.getByRole("listitem").last().scrollIntoViewIfNeeded();
  expect((await heading.boundingBox())!.y).toBeCloseTo(startY, 0);
  expect((await close.boundingBox())!.y).toBeCloseTo(closeY, 0);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(day).toBeFocused();
  await expect(day).not.toHaveCSS("box-shadow", "none");

  await day.click();
  await expect(dialog.getByRole("listitem")).toHaveCount(14);
  await close.click();
  await expect(dialog).toBeHidden();
  await expect(day).toHaveCSS("box-shadow", "none");

  await day.press("Enter");
  await expect(dialog.getByRole("listitem")).toHaveCount(14);
  expect(dayRequests).toBe(1);
  await mapLink.click();
  await expect(page).toHaveURL(/\/maps\/bhop_test_day\?style=normal$/);
});

test("the profile's world-record count opens all styles without changing table filters", async ({
  page,
  request,
}) => {
  const list = await request.get("/v1/players");
  const { players }: Schemas["PlayerList"] = await list.json();
  let profile: Schemas["PlayerProfile"] | undefined;
  for (const player of players.slice(0, 8)) {
    const response = await request.get(`/v1/players/${player.steamid64}`);
    if (!response.ok()) continue;
    const candidate: Schemas["PlayerProfile"] = await response.json();
    if (candidate.all_styles.world_records > 0) {
      profile = candidate;
      break;
    }
  }
  test.skip(!profile, "No world-record holder in the API sample");
  const path = `/players/${profile!.steamid64}`;
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.clock.setFixedTime(new Date("2026-12-05T12:00:00Z"));
  await page.goto(path);
  const metric = page
    .getByRole("region", { name: "Player summary" })
    .getByRole("button", { name: /World records/ });
  const styles: string[] = [];
  const pending = Promise.withResolvers<void>();
  const requestedCursors: (string | null)[] = [];
  await page.route(
    `**/v1/players/${profile!.steamid64}/personal-bests?**`,
    async (route) => {
      const params = new URL(route.request().url()).searchParams;
      if (params.get("records") !== "true") {
        await route.continue();
        return;
      }
      styles.push(params.get("style") ?? "all");
      const cursor = params.get("cursor");
      requestedCursors.push(cursor);
      const record = cursor
        ? {
            run_id: 2,
            map: "bhop_second",
            style: "autosync",
            track: 1,
            time: 25,
            finished_at: "2026-12-02T22:05:00Z",
          }
        : {
            run_id: 1,
            map: "bhop_first",
            style: "normal",
            track: 0,
            time: 12,
            finished_at: "2026-12-05T09:15:00Z",
          };
      await pending.promise;
      await route.fulfill({
        json: {
          personal_bests: cursor
            ? [
                record,
                {
                  ...record,
                  run_id: 3,
                  map: "bhop_older",
                  finished_at: "2026-11-28T14:03:00Z",
                },
              ]
            : [record],
          next_cursor: cursor ? null : "next",
        },
      });
    },
  );

  await page.setViewportSize({ width: 320, height: 800 });
  await metric.click();
  const dialog = page.getByRole("dialog", { name: "World records" });
  const loading = dialog.getByRole("status");
  await expect(loading.getByText("Loading world records…")).toBeVisible();
  await expect(loading.locator("svg")).toHaveCSS("animation-name", "spin");
  const shimmer = loading.locator("span").first();
  await expect(shimmer).toHaveCSS("animation-name", "sj-skeleton-sweep");
  await expect(shimmer).toHaveCSS("animation-direction", "alternate");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(loading.locator("svg")).toHaveCSS("animation-name", "none");
  await expect(shimmer).toHaveCSS("animation-name", "none");
  pending.resolve();
  await expect(loading.getByText("Loading world records…")).toBeHidden();
  await expect(
    dialog.getByRole("link", { name: "bhop_first", exact: true }),
  ).toBeVisible();
  await expect(
    dialog.locator('time[datetime="2026-12-05T09:15:00Z"]'),
  ).toHaveText("2h ago");
  await dialog.getByRole("button", { name: "Show more" }).click();
  await expect(
    dialog.getByRole("link", { name: "bhop_second", exact: true }),
  ).toBeVisible();
  await expect(dialog.getByText("Autosync · Bonus 1").first()).toBeVisible();
  await expect(
    dialog.locator('time[datetime="2026-12-02T22:05:00Z"]'),
  ).toHaveText("3 days ago");
  await expect(
    dialog.locator('time[datetime="2026-11-28T14:03:00Z"]'),
  ).toHaveText("Nov 28, 2026, 14:03 UTC");
  const date = dialog.locator('time[datetime="2026-12-02T22:05:00Z"]');
  const style = dialog.getByText("Autosync · Bonus 1").first();
  expect((await date.boundingBox())!.y).toBeGreaterThan(
    (await style.boundingBox())!.y,
  );
  expect([...new Set(styles)]).toEqual(["all"]);
  expect([...new Set(requestedCursors)]).toEqual([null, "next"]);
  await expect(dialog.getByRole("listitem")).toHaveCount(3);
  const body = dialog.getByRole("list").locator("../..");
  expect(await body.evaluate((el) => el.scrollWidth)).toBe(
    await body.evaluate((el) => el.clientWidth),
  );
  await expect(dialog.getByLabel("Placement 1", { exact: true })).toHaveCount(
    3,
  );
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(metric).toBeFocused();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await metric.click();
  const map = dialog.getByRole("link", { name: "bhop_first", exact: true });
  await expect(map).toHaveAttribute("href", "/maps/bhop_first?style=normal");
  const run = dialog.getByRole("link", {
    name: /View world record on bhop_first/,
  });
  await expect(run).toHaveAttribute("href", "/runs/1");
  const runTime = dialog.getByText("12.000", { exact: true });
  await run.hover({ position: { x: 4, y: 4 } });
  await expect(runTime).toHaveCSS("text-decoration-line", "underline");
  await map.hover();
  await expect(map).toHaveCSS("text-decoration-line", "none");
  await expect(runTime).toHaveCSS("text-decoration-line", "none");
  const time = (await runTime.boundingBox())!;
  await page.mouse.click(time.x + time.width / 2, time.y + time.height / 2);
  await expect(page).toHaveURL(/\/runs\/1$/);
});

test("profiles show the best places across API pages before Show more", async ({
  page,
  request,
}) => {
  const found = await playerWithSeveralBests(request);
  test.skip(!found, "The API sample has no personal best to use as a fixture.");
  const { player, style } = found!;
  const seed = style.personal_bests[0];
  if (!seed) throw new Error("No personal best to use as a fixture");
  const row = (rank: number) => ({
    ...seed,
    rank,
    run_id: rank,
    map: `bhop_test_${rank}`,
  });
  await page.route(
    `**/v1/players/${player.steamid64}/personal-bests?**`,
    async (route) => {
      const after = new URL(route.request().url()).searchParams.get("cursor");
      await route.fulfill({
        json: after
          ? { personal_bests: [row(1)], next_cursor: null }
          : {
              personal_bests: Array.from({ length: 50 }, (_, i) => row(i + 2)),
              next_cursor: "next",
            },
      });
    },
  );
  await page.route("**/v1/maps/bhop_test_1/leaderboard?**", (route) =>
    route.fulfill({
      json: {
        entries: [
          { rank: 1, time: seed.time },
          { rank: 2, time: seed.time + 0.125 },
        ],
      },
    }),
  );
  await page.goto(
    `/players/${player.steamid64}?style=${encodeURIComponent(style.style)}&q=test`,
  );
  const table = page.getByRole("table", { name: "Personal bests" });
  const place = table.getByRole("columnheader", { name: "Place" });
  const rows = table.locator("tbody tr");
  await expect(place).toHaveAttribute("aria-sort", "ascending");
  await expect(place.locator("svg")).toHaveCount(0);
  await expect(rows).toHaveCount(50);
  await expect(
    rows.first().getByRole("link", { name: "bhop_test_1", exact: true }),
  ).toBeVisible();

  const record = rows.first().getByRole("link", { name: /^World record / });
  const badge = rows.first().getByText("WR", { exact: true });
  const map = rows
    .first()
    .getByRole("link", { name: "bhop_test_1", exact: true });
  await expect(badge).toBeVisible();
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() =>
        map.evaluate((label) => {
          const badge = label.nextElementSibling;
          if (!badge || badge.textContent !== "WR")
            throw new Error("Missing aligned WR badge");
          const mapBox = label.getBoundingClientRect();
          const badgeBox = badge.getBoundingClientRect();
          return Math.abs(
            mapBox.y + mapBox.height / 2 - badgeBox.y - badgeBox.height / 2,
          );
        }),
      )
      .toBeLessThan(0.5);
  }
  await expect(record).toHaveClass(/text-gold/);
  await expect(record.locator("svg")).toBeVisible();
  await expect(
    rows.first().getByText("(−0.125)", { exact: true }),
  ).toBeVisible();
  await expect(rows.first().getByText("(+0.000)", { exact: true })).toHaveCount(
    0,
  );

  await page.getByRole("button", { name: "Show more" }).click();
  await expect(rows).toHaveCount(51);
  await expect(
    rows.last().getByRole("link", { name: "bhop_test_51", exact: true }),
  ).toBeVisible();
  await place.getByRole("button").click();
  await expect(place).toHaveAttribute("aria-sort", "descending");
  await expect(place.locator("svg")).toHaveCount(1);
  await expect(
    rows.first().getByRole("link", { name: "bhop_test_51", exact: true }),
  ).toBeVisible();
  await place.getByRole("button").click();
  await expect(place).toHaveAttribute("aria-sort", "ascending");
  await expect(place.locator("svg")).toHaveCount(0);
});

test("profile personal-best headers sort twice and then restore their default", async ({
  page,
  request,
}) => {
  const found = await playerWithSeveralBests(request);
  test.skip(!found, "The API sample has no profile with two personal bests.");
  const { player, style } = found!;

  await page.goto(
    `/players/${player.steamid64}?style=${encodeURIComponent(style.style)}`,
  );
  const table = page.getByRole("table", { name: "Personal bests" });
  await expect(table).toBeVisible();
  const timeHeader = table.getByRole("columnheader", { name: "Time" });
  const timeButton = timeHeader.getByRole("button", { name: "Time" });
  const defaultMaps = await table
    .locator("tbody tr")
    .evaluateAll((rows) =>
      rows.map((row) =>
        (row as HTMLTableRowElement).cells[1]?.textContent?.trim(),
      ),
    );

  await expect(timeHeader).toHaveAttribute("aria-sort", "none");
  await expect(timeHeader.locator("svg")).toHaveCount(0);
  await timeButton.click();
  await expect(timeHeader).toHaveAttribute("aria-sort", "ascending");
  await expect(timeHeader.locator("svg")).toHaveCount(1);
  await timeButton.click();
  await expect(timeHeader).toHaveAttribute("aria-sort", "descending");
  await timeButton.click();
  await expect(timeHeader).toHaveAttribute("aria-sort", "none");
  await expect(timeHeader.locator("svg")).toHaveCount(0);
  await expect
    .poll(() =>
      table
        .locator("tbody tr")
        .evaluateAll((rows) =>
          rows.map((row) =>
            (row as HTMLTableRowElement).cells[1]?.textContent?.trim(),
          ),
        ),
    )
    .toEqual(defaultMaps);
});

test("profile run dates update when the UTC day changes", async ({
  page,
  request,
}) => {
  const found = await playerWithSeveralBests(request);
  test.skip(!found, "The API sample has no profile with multiple dated bests.");
  const { player, style } = found!;
  const pb = style.personal_bests.find((best) => best.finished_at != null);
  test.skip(!pb?.finished_at, "The API sample has no dated personal best.");

  const finishedAt = pb!.finished_at!;
  const date = new Date(finishedAt);
  const beforeMidnight = new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate() + 3,
      23,
      59,
    ),
  );
  await page.clock.install({ time: beforeMidnight });
  await page.goto(
    `/players/${player.steamid64}?style=${encodeURIComponent(style.style)}`,
  );
  const table = page.getByRole("table", { name: "Personal bests" });
  const dateLabel = table.locator(`time[datetime="${finishedAt}"]`).first();
  await expect(dateLabel).toHaveText("3 days ago");
  await page.clock.fastForward(2 * 60 * 1000);
  await expect(dateLabel).toHaveText("4 days ago");
});

test("player directory last-active dates update when the UTC day changes", async ({
  page,
  request,
}) => {
  const response = await request.get("/v1/players");
  expect(response.ok()).toBeTruthy();
  const { players }: Schemas["PlayerList"] = await response.json();
  const player = players.find((item) => item.latest_run);
  if (!player?.latest_run) throw new Error("No recent player run available");

  const finishedAt = player.latest_run.finished_at;
  const date = new Date(finishedAt);
  const beforeMidnight = new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate() + 3,
      23,
      59,
    ),
  );
  await page.clock.install({ time: beforeMidnight });
  await page.goto(`/players?q=${player.steamid64}`);
  const table = page.getByRole("table", {
    name: "Players and their latest runs",
  });
  const row = table.getByRole("row").filter({
    has: page.locator(`a[href="/players/${player.steamid64}"]`),
  });
  const dateLabel = row.locator(`time[datetime="${finishedAt}"]`).first();
  await expect(dateLabel).toHaveText("3 days ago");
  await page.clock.fastForward(2 * 60 * 1000);
  await expect(dateLabel).toHaveText("4 days ago");
});

async function playerWithSeveralBests(request: APIRequestContext) {
  const response = await request.get("/v1/players");
  expect(response.ok()).toBeTruthy();
  const { players }: Schemas["PlayerList"] = await response.json();
  for (const player of players.slice(0, 8)) {
    const profileResponse = await request.get(
      `/v1/players/${player.steamid64}`,
    );
    if (!profileResponse.ok()) continue;
    const profile: Schemas["PlayerProfile"] = await profileResponse.json();
    const style = profile.styles.find(
      (item) =>
        item.personal_bests.filter((best) => best.finished_at != null).length >=
        2,
    );
    if (style) return { player, style };
  }
  return undefined;
}
