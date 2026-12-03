import { expect, test } from "@playwright/test";

const map = process.env.SJ_E2E_MAP ?? "bhop_forest";
const blue = "rgb(61, 139, 255)";
const gold = "rgb(232, 185, 49)";
const green = "rgb(61, 220, 132)";
const charts: {
  path: string;
  title: string | RegExp;
  plot: RegExp;
  role?: "group";
  summaryColors: string[];
  range?: { id: string; initial: string; choice: string };
}[] = [
  {
    path: "/players",
    title: "Player history",
    plot: /Cumulative players/,
    summaryColors: [blue],
    range: { id: "player-history", initial: "All time", choice: "Month" },
  },
  {
    path: "/activity",
    title: "Run history",
    plot: /Runs and world records/,
    summaryColors: [blue, gold],
    range: { id: "run-history", initial: "All time", choice: "Year" },
  },
  {
    path: "/servers?preview=mock",
    title: "Server activity",
    plot: /Average players online/,
    summaryColors: [green, green],
    range: { id: "server-activity", initial: "24h", choice: "7d" },
  },
  {
    path: `/maps/${map}`,
    title: /^(WR|Pre-2\.0 record) history$/,
    plot: /record history\. Each point/,
    role: "group",
    summaryColors: [gold],
  },
];

for (const {
  path,
  title,
  plot,
  role = "img",
  summaryColors,
  range,
} of charts) {
  test(`the chart on ${path} remembers both collapse and expand`, async ({
    page,
  }) => {
    if (range) {
      await page.addInitScript((id) => {
        const key = `sourcejump:chart:${id}:range`;
        if (localStorage.getItem(key) === null)
          localStorage.setItem(key, "unavailable");
      }, range.id);
    }
    await page.goto(path);
    const chart = page.getByRole("region", { name: title });
    const graph = chart.getByRole(role, { name: plot });
    const collapse = chart.getByRole("button", { name: /^Collapse / });
    const expand = chart.getByRole("button", { name: /^Expand / });
    const selected =
      range && chart.getByRole("button", { name: range.choice, exact: true });

    await expect(graph).toBeVisible();
    if (range && selected) {
      await expect(
        chart.getByRole("button", { name: range.initial, exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
      await selected.click();
      await expect(selected).toHaveAttribute("aria-pressed", "true");
    }
    await expect(collapse).toHaveAttribute("aria-expanded", "true");
    const toggleBox = await collapse.boundingBox();
    const arrowBox = await collapse.locator("svg").boundingBox();
    expect(arrowBox!.y + arrowBox!.height / 2).toBeCloseTo(
      toggleBox!.y + toggleBox!.height / 2,
    );
    await collapse.press("Enter");
    await expect(expand).toHaveAttribute("aria-expanded", "false");
    await expect(graph).toBeHidden();

    await page.reload();
    await expect(expand).toBeVisible();
    await expect(graph).toBeHidden();
    const numbers = chart.locator("header strong");
    await expect(numbers).toHaveCount(summaryColors.length);
    for (const [index, color] of summaryColors.entries()) {
      await expect(numbers.nth(index)).toHaveCSS("color", color);
    }
    await expand.click();
    await expect(graph).toBeVisible();
    if (selected)
      await expect(selected).toHaveAttribute("aria-pressed", "true");

    await page.reload();
    await expect(collapse).toBeVisible();
    await expect(graph).toBeVisible();
    if (selected)
      await expect(selected).toHaveAttribute("aria-pressed", "true");
  });
}
