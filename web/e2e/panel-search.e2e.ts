import { expect, test } from "@playwright/test";

const contender = {
  steamid64: "76561198000000001",
  name: "Catalyst Cat",
  country_code: "AU",
};
const map = { name: "bhop_catalyst", tier: 6, players: 829 };

test.beforeEach(async ({ page }) => {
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

test("rail search stays aligned and opens only for a query", async ({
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
  await input.focus();
  await expect(icon).toHaveCSS("color", "rgb(61, 139, 255)");
  await expect(input).toHaveCSS("border-top-color", "rgb(46, 48, 54)");
  await expect(input).toHaveCSS("outline-style", "none");
  const list = rail.getByRole("listbox");
  await expect(input).toHaveAttribute("aria-expanded", "false");
  await expect(list).toBeHidden();
  await input.fill("   ");
  await expect(list).toBeHidden();
  await input.fill("cat");
  await expect(list.getByRole("option")).toHaveCount(2);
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

test("typing groups players before maps with neutral result names and clearing closes the list", async ({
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
  await expect(list.getByText("Players", { exact: true })).toHaveCSS(
    "color",
    "rgb(106, 166, 255)",
  );
  await expect(list.getByText("Maps", { exact: true })).toHaveCSS(
    "color",
    "rgb(175, 153, 246)",
  );
  await expect(list.getByRole("img", { name: "Australia" })).toHaveCSS(
    "width",
    "18px",
  );
  await expect(
    list.getByText("Catalyst Cat", { exact: true }).locator(".."),
  ).toHaveCSS("color", "rgb(236, 236, 238)");
  await expect(
    list.getByText("bhop_catalyst", { exact: true }).locator(".."),
  ).toHaveCSS("color", "rgb(236, 236, 238)");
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
  const clear = rail.getByRole("button", { name: "Clear the search" });
  await expect(clear).toHaveCSS("cursor", "pointer");
  await clear.click();
  await expect(input).toHaveValue("");
  await expect(list).toBeHidden();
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
  await expect(page.locator("html")).toHaveAttribute("data-rail", "collapsed");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(input).toBeFocused();
  expect((await input.boundingBox())!.width).toBeLessThan(240);
  await expect(rail.getByRole("listbox")).toBeHidden();
  await input.press("Escape");
  await expect(input).toBeHidden();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toBeFocused();
});

test("a pending query clears old matches without a placeholder or reopening after Escape", async ({
  page,
}) => {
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
    await input.fill("cat");
    await expect(list.getByRole("option")).toHaveCount(2);
    const request = page.waitForRequest("**/v1/maps?q=wait&*");
    await input.fill("wait");
    await request;
    await expect(input).toHaveAttribute("aria-busy", "true");
    await expect(list).toBeHidden();
    await expect(page.getByText("Searching…", { exact: true })).toBeHidden();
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

test("player search uses the same focus styling and can be cleared", async ({
  page,
}) => {
  await page.goto("/players");
  const input = page.getByRole("searchbox", {
    name: "Search players",
    exact: true,
  });
  await expect(input).toHaveAttribute("placeholder", "Name or SteamID");
  const icon = input.locator("..").locator("svg");
  const iconColor = await icon.evaluate(
    (element) => getComputedStyle(element).color,
  );
  await input.focus();
  await expect(icon).toHaveCSS("color", iconColor);
  await expect(input).toHaveCSS("border-top-color", "rgb(46, 48, 54)");
  await expect(input).toHaveCSS("outline-style", "none");
  await input.fill("Catalyst");
  const box = (await input.boundingBox())!;
  await page.mouse.click(box.x + box.width - 20, box.y + box.height / 2);
  await expect(input).toHaveValue("");
});
