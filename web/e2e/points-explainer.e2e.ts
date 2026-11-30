import { expect, test } from "@playwright/test";
import { readRecordFormula } from "../src/features/leaderboards/points";

test("the home leader's points use the same gold as their first-place badge", async ({
  page,
}) => {
  await page.goto("/");
  const firstPlayer = page
    .getByRole("region", { name: "Top players" })
    .getByRole("listitem")
    .first();
  const badge = firstPlayer.getByText("1", { exact: true });
  const points = firstPlayer.getByRole("link").locator(":scope > span").last();
  await expect(badge).toBeVisible();
  const gold = await badge.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  await expect(points).toHaveCSS("color", gold);
});

test("the points disclosure explains the configured formula and fits a small screen", async ({
  page,
  request,
}) => {
  const response = await request.get("/v1/leaderboards/points?limit=1");
  expect(response.ok()).toBe(true);
  const { points } = (await response.json()) as { points: object };
  const policy = readRecordFormula(points);
  await page.goto("/leaderboards");
  const summary = page
    .locator("summary")
    .filter({ hasText: "How points work" });
  const disclosure = summary.locator("..");
  const tiers = disclosure.getByRole("table", { name: "Points by tier" });
  await expect(tiers).toBeHidden();
  await summary.click();
  const example = disclosure.getByRole("table", {
    name: "Points worked example",
  });
  if (policy) {
    await expect(
      disclosure.getByText("Completion points", { exact: true }),
    ).toBeVisible();
    await expect(
      disclosure.getByText(/Share of the world record.s speed points/),
    ).toBeVisible();
    const firstTier = tiers.getByRole("row").nth(1).getByRole("cell");
    await expect(firstTier.nth(1)).toHaveText(
      new Intl.NumberFormat("en").format(policy.finish_base),
    );
    await expect(
      example.getByRole("row", { name: /30\.00 s.*WR.*100%/ }),
    ).toBeVisible();
    await expect(
      disclosure.getByRole("heading", { name: "The exact formula" }),
    ).toBeVisible();
  } else {
    await expect(disclosure.getByText(/Finishing earns/)).toBeVisible();
    await expect(example).toHaveCount(0);
  }

  await page.setViewportSize({ width: 320, height: 844 });
  await expect(summary).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(320);
  await summary.click();
  await expect(disclosure).not.toHaveAttribute("open", "");
});
