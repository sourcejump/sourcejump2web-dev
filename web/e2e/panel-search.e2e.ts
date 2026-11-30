import { expect, test } from "@playwright/test";

const contender = { steamid64: "76561198000000001", name: "Catalyst Cat" };
const map = { name: "bhop_catalyst", tier: 6, players: 829 };

test.beforeEach(async ({ page }) => {
  await page.route("**/v1/leaderboards?*", (route) =>
    route.fulfill({
      json: { top_players: [{ player: contender, rank: 1, points: 95098 }] },
    }),
  );
  await page.route("**/v1/runs?*", (route) =>
    route.fulfill({
      json: {
        runs: [
          {
            map: map.name,
            style: "normal",
            track: 0,
            time: 303.371,
            finished_at: "2026-11-01T00:00:00Z",
          },
        ],
      },
    }),
  );
  await page.route("**/v1/servers", (route) =>
    route.fulfill({
      json: {
        servers: [
          {
            hostname: "Empty server",
            online: true,
            players: 0,
            max_slots: 64,
            map: map.name,
          },
          {
            hostname: "Busy hops",
            online: true,
            players: 40,
            max_slots: 64,
            map: map.name,
          },
          {
            hostname: "Offline server",
            online: false,
            players: 50,
            max_slots: 64,
            map: map.name,
          },
        ],
      },
    }),
  );
  await page.route("**/v1/players?*", async (route) => {
    const query = new URL(route.request().url()).searchParams.get("q");
    await route.fulfill({
      json: { players: query === "cat" ? [contender] : [] },
    });
  });
  await page.route("**/v1/maps?*", async (route) => {
    const query = new URL(route.request().url()).searchParams.get("q");
    await route.fulfill({
      json: { maps: query === "cat" || query === "bhop" ? [map] : [] },
    });
  });
  await page.goto("/dev/ui");
});

test("rail search is aligned and opens live suggestions before typing", async ({
  page,
}) => {
  const rail = page.locator("#side-rail");
  const input = rail.getByRole("combobox", { name: "Search players or maps" });
  const icon = rail.getByRole("search").locator("svg").first();
  const homeIcon = rail
    .getByRole("link", { name: "Home", exact: true })
    .locator("svg");
  await expect(input).toBeVisible();
  expect((await icon.boundingBox())!.x).toBe((await homeIcon.boundingBox())!.x);
  await input.click();
  const list = rail.getByRole("listbox");
  await expect(list.getByRole("group", { name: "Top players" })).toContainText(
    "95,098 pts",
  );
  await expect(
    list.getByRole("group", { name: "Recently beaten maps" }),
  ).toContainText(map.name);
  await expect(
    list.getByRole("group", { name: "Busiest servers" }).getByRole("option"),
  ).toHaveText([/Busy hops/, /Empty server.*0\/64/]);
  const railBox = (await rail.boundingBox())!;
  const inputBox = (await input.boundingBox())!;
  const listBox = (await list.boundingBox())!;
  expect(inputBox.x).toBeGreaterThan(railBox.x);
  expect(inputBox.x + inputBox.width).toBeLessThan(railBox.x + railBox.width);
  expect(listBox.width).toBe(inputBox.width);
  expect(listBox.y).toBeGreaterThanOrEqual(inputBox.y + inputBox.height);
  await input.press("Escape");
  await expect(list).toBeHidden();
  await input.click();
  await expect(list).toBeVisible();
});

test("typing updates results in place and clears back to suggestions", async ({
  page,
}) => {
  const rail = page.locator("#side-rail");
  const input = rail.getByRole("combobox");
  const list = rail.getByRole("listbox");
  await input.fill("cat");
  await expect(list.getByRole("group")).toHaveText([
    /Players.*Catalyst Cat/,
    /Maps.*bhop_catalyst/,
  ]);
  await input.press("ArrowDown");
  await expect(
    list.getByRole("option", { name: /Catalyst Cat/ }),
  ).toHaveAttribute("aria-selected", "true");
  await input.press("ArrowDown");
  await expect(
    list.getByRole("option", { name: /bhop_catalyst/ }),
  ).toHaveAttribute("aria-selected", "true");
  await input.press("Escape");
  await expect(list).toBeHidden();
  await input.click();
  await expect(list).toBeVisible();
  await input.fill("CAT");
  await input.press("ArrowDown");
  await expect(
    list.getByRole("option", { name: /Catalyst Cat/ }),
  ).toHaveAttribute("aria-selected", "true");
  await input.fill("bhop");
  await expect(list.getByRole("group")).toHaveText([/Maps.*bhop_catalyst/]);
  await input.fill("zzzzz");
  await expect(list).toContainText("No players or maps match");
  await rail.getByRole("button", { name: "Clear the search" }).click();
  await expect(list.getByRole("group", { name: "Top players" })).toBeVisible();
});

test("collapsed rail keeps the search icon aligned and opens a compact field", async ({
  page,
}) => {
  const rail = page.locator("#side-rail");
  await rail.getByRole("button", { name: "Toggle side panel" }).click();
  const trigger = rail.getByRole("button", { name: "Search players and maps" });
  const homeIcon = rail
    .getByRole("link", { name: "Home", exact: true })
    .locator("svg");
  await expect(trigger).toBeVisible();
  await expect
    .poll(async () =>
      Math.abs(
        (await trigger.locator("svg").boundingBox())!.x -
          (await homeIcon.boundingBox())!.x,
      ),
    )
    .toBeLessThan(1);
  await trigger.click();
  const input = rail.getByRole("combobox");
  await expect(input).toBeFocused();
  expect((await input.boundingBox())!.width).toBeLessThan(240);
  await expect(rail.getByRole("group", { name: "Top players" })).toBeVisible();
  await input.press("Escape");
  await input.press("Escape");
  await expect(input).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("an in-flight query cannot reopen dismissed results", async ({ page }) => {
  let release!: () => void;
  const responseAllowed = new Promise<void>((resolve) => {
    release = resolve;
  });
  for (const resource of ["players", "maps"]) {
    await page.route(`**/v1/${resource}?q=wait&*`, async (route) => {
      await responseAllowed;
      await route.fulfill({ json: { [resource]: [] } });
    });
  }
  const input = page.locator("#side-rail").getByRole("combobox");
  const list = page.locator("#side-rail").getByRole("listbox");
  try {
    const request = page.waitForRequest("**/v1/maps?q=wait&*");
    await input.fill("wait");
    await request;
    await expect(list).toContainText("Searching");
    await input.press("Escape");
    const response = page.waitForResponse("**/v1/maps?q=wait&*");
    release();
    await response;
    await expect(list).toBeHidden();
    await input.click();
    await expect(list).toContainText("No players or maps match");
  } finally {
    release();
  }
});
