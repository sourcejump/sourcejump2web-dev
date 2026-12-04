// A new player can find the video, practise movement and reach the command reference.
import { expect, test } from "@playwright/test";

test("keeps the video guide and game commands easy to reach on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/help");
  await expect(
    page.getByRole("heading", { name: "Getting started" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Find a server" }),
  ).toHaveAttribute("href", "/servers");
  const hero = page.getByRole("region", { name: "Getting started" });
  await expect(hero.getByRole("link", { name: "Your first hops" })).toHaveCount(
    0,
  );
  const video = page.getByRole("link", { name: /Open YouTube playlist/ });
  await expect(video.getByText("Open YouTube playlist")).toBeInViewport();
  await expect(video).toHaveAttribute("target", "_blank");
  await expect(video).toHaveAttribute(
    "href",
    /^https:\/\/www\.youtube\.com\/playlist\?list=/,
  );
  const tabs = page.getByRole("navigation", { name: "Help pages" });
  expect((await tabs.boundingBox())!.y).toBeGreaterThan(
    (await hero.boundingBox())!.y + (await hero.boundingBox())!.height,
  );
  await expect(tabs.evaluate((el) => el.scrollWidth)).resolves.toBe(
    await tabs.evaluate((el) => el.clientWidth),
  );
  const commands = tabs.getByRole("link", { name: "Game commands" });
  await expect(commands).toBeInViewport();
  await commands.click();
  await expect(page).toHaveURL(/\/help\/commands$/);
  await expect(commands).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("heading", { name: "Commands", level: 1 }),
  ).toBeVisible();
});

test("keeps the original movement steps and all 13 starter commands", async ({
  page,
}) => {
  await page.goto("/help");
  const lesson = page.getByRole("region", { name: "Your first hops" });
  await expect(lesson.getByRole("listitem")).toHaveCount(4);
  await expect(lesson.locator("kbd").allTextContents()).resolves.toEqual([
    "W",
    "W",
    "W",
    "A",
    "A",
    "D",
  ]);
  await page.locator("summary").getByText("Commands", { exact: true }).click();
  const commands = page.locator("#commands");
  await expect(commands.locator("dt")).toHaveCount(13);
  await expect(commands.getByText("!wrdisplay", { exact: true })).toBeVisible();
  await expect(commands.getByText(/out of chat/)).toBeVisible();
  await expect(
    commands.getByRole("link", { name: "All commands" }),
  ).toHaveAttribute("href", "/help/commands");
});

test("opens reference topics with the keyboard and fragment links", async ({
  page,
}) => {
  await page.goto("/help");
  const about = page
    .locator("summary")
    .filter({ hasText: "What SourceJump is" });
  const connecting = page.locator("#connecting-a-server");
  await expect(connecting).toBeHidden();
  await about.press("Enter");
  await page.getByRole("link", { name: "Connecting a server" }).click();
  await expect(page).toHaveURL(/#connecting-a-server$/);
  await expect(connecting).toBeVisible();
  await expect(
    connecting.getByRole("img", { name: "Verified by SourceJump" }),
  ).toBeVisible();
  await page.reload();
  await expect(connecting).toBeVisible();
});

for (const width of [320, 1024, 1440]) {
  test(`opens each topic below its summary at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 780 });
    await page.goto("/help");
    const reference = page.getByRole("region", { name: "Bhop reference" });
    const topics = reference.locator("summary");
    await expect(topics).toHaveCount(7);

    for (const summary of await topics.all()) {
      const footer = (await page.getByRole("contentinfo").boundingBox())!;
      const summaryHeight = (await summary.boundingBox())!.height;
      await summary.evaluate(
        (el, top) => window.scrollBy(0, el.getBoundingClientRect().top - top),
        footer.y - summaryHeight - 8,
      );
      const before = (await summary.boundingBox())!;
      await page.mouse.click(
        before.x + before.width / 2,
        before.y + before.height / 2,
      );
      const content = summary.locator("+ div");
      await expect(content).toBeVisible();
      const after = (await summary.boundingBox())!;
      expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
      expect((await content.boundingBox())!.y).toBeGreaterThanOrEqual(
        after.y + after.height - 1,
      );
      expect(await page.locator("html").evaluate((el) => el.scrollWidth)).toBe(
        width,
      );
      await page.mouse.click(
        after.x + after.width / 2,
        after.y + after.height / 2,
      );
      await expect(content).toBeHidden();
    }
  });
}

test("leaves space for descriptions and the audience filter beside the site rail", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("/help/commands");
  const search = page.getByRole("searchbox", {
    name: "Search commands and aliases",
  });
  const admins = page.getByRole("button", { name: "Admins" });
  await expect(admins).toBeInViewport();
  await search.fill("restart");
  const table = page.getByRole("table", { name: /Timer/ });
  await expect(table.getByText("!restart", { exact: true })).toBeVisible();
  const description = table.getByRole("columnheader", { name: "What it does" });
  expect((await description.boundingBox())!.width).toBeGreaterThan(240);
});

test("offers the Discord invitation inside Questions", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/help");
  const questions = page.getByRole("region", { name: "Questions?" });
  await expect(
    questions.getByRole("heading", { name: "SourceJump" }),
  ).toBeVisible();
  const join = questions.getByRole("link", { name: "Join Discord" });
  await expect(join).toHaveAttribute("href", /^https:\/\/discord\.gg\//);
  await expect(join).toHaveAttribute("target", "_blank");
  expect(await page.locator("html").evaluate((el) => el.scrollWidth)).toBe(320);
});
