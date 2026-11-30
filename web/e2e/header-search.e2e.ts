import { expect, test } from "@playwright/test";

test("mobile search keeps its live results and returns focus when closed", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.route("**/v1/players?*", (route) =>
    route.fulfill({
      json: {
        players: [{ steamid64: "76561198000000001", name: "Catalyst Cat" }],
      },
    }),
  );
  await page.route("**/v1/maps?*", (route) =>
    route.fulfill({
      json: { maps: [{ name: "bhop_catalyst", tier: 6, players: 829 }] },
    }),
  );
  await page.goto("/dev/ui");
  const header = page.getByRole("banner");
  const trigger = header.getByRole("button", {
    name: "Search players and maps",
  });
  const input = header.getByRole("combobox");
  await trigger.click();
  await expect(input).toBeFocused();
  await input.fill("cat");
  await expect(header.getByRole("group")).toHaveText([
    /Players.*Catalyst Cat/,
    /Maps.*bhop_catalyst/,
  ]);
  await input.press("Escape");
  await input.press("Escape");
  await expect(input).toBeHidden();
  await expect(trigger).toBeFocused();
});
