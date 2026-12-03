import { expect, test } from "@playwright/test";
import { serverAddress } from "../src/features/servers/serverAddressFormat";

test("the server preview shows status, clipboard and roster states", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/servers?preview=mock");
  const servers = page.getByRole("region", { name: "Servers", exact: true });
  const card = (name: string) =>
    servers.getByRole("listitem").filter({
      has: page.getByRole("heading", { name }),
    });

  await expect(servers.getByText("Sample data")).toBeVisible();
  const main = card("North America · Main");
  const online = main.getByText("Online", { exact: true });
  await expect(online).toBeVisible();
  const verified = { name: "Verified by SourceJump" };
  const heading = main.getByRole("heading", { level: 3 });
  const badge = heading.getByRole("img", verified);
  await expect(badge).toHaveAttribute("data-tooltip", verified.name);
  await badge.hover();
  const tip = page.getByRole("tooltip").filter({ hasText: verified.name });
  await expect(tip).toBeHidden();
  await expect(tip).toBeVisible();
  await expect(tip).toHaveCSS("border-top-left-radius", "8px");
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();
  const nameBox = await heading.getByText("North America · Main").boundingBox();
  const badgeBox = await badge.boundingBox();
  expect(badgeBox!.y + badgeBox!.height / 2).toBeCloseTo(
    nameBox!.y + nameBox!.height / 2,
  );
  const join = main.getByRole("link", { name: "Join North America · Main" });
  await expect(join).toHaveAttribute(
    "href",
    "steam://connect/192.0.2.10:27015",
  );
  const onlineBox = await online.boundingBox();
  const joinBox = await join.boundingBox();
  expect(onlineBox!.x + onlineBox!.width / 2).toBeCloseTo(
    joinBox!.x + joinBox!.width / 2,
  );
  await main.getByRole("button", { name: "Copy 192.0.2.10:27015" }).click();
  await expect(main.getByRole("status")).toHaveText("Address copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "192.0.2.10:27015",
  );

  const community = card("Europe · Community");
  await expect(community.getByText("Online", { exact: true })).toBeVisible();
  await expect(community.getByRole("img", verified)).toHaveCount(0);
  const offline = card("Europe · Classic");
  await expect(offline.getByText("Offline", { exact: true })).toHaveCSS(
    "color",
    "rgb(240, 106, 106)",
  );
  await expect(offline.getByText("Last seen", { exact: false })).toBeVisible();
  await expect(offline.getByRole("link", { name: /^Join/ })).toHaveCount(0);
  const ipv6 = card("Community · IPv6");
  await expect(
    ipv6.getByRole("button", { name: "Copy [2001:db8::20]:27015" }),
  ).toBeVisible();
  await expect(
    card("Asia · Workshop").getByRole("link", { name: "bhop_workshop_test" }),
  ).toHaveCount(0);

  for (const [name, message] of [
    ["North America · Main", "drift"],
    ["Oceania · Practice", "Nobody's on right now."],
    ["Asia · Workshop", "Player lists aren't available for servers yet."],
    ["North America · Bonus", "Couldn't load the players."],
  ]) {
    await card(name!)
      .getByRole("button", { name: /players, see who's playing/ })
      .click();
    const dialog = page.getByRole("dialog", { name });
    await expect(dialog.getByText(message!, { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  }

  await servers.getByRole("link", { name: "Whitelist" }).click();
  await expect(page).toHaveURL(/preview=mock&view=whitelist/);
  await expect(card("Oceania · Invitational")).toBeVisible();
  await expect(main).toHaveCount(0);
  await servers.getByRole("link", { name: "Staff cases" }).click();
  await expect(servers.getByText("Unlisted", { exact: true })).toBeVisible();
  await expect(
    servers
      .getByText("Not compliant", { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await expect(
    servers.getByText("Listed, but not heard from yet.", { exact: false }),
  ).toBeVisible();
});

test("the server graph stays compact and the cards fit on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/servers?preview=mock");
  const region = page.getByRole("region", { name: "Server activity" });
  await expect(region.getByText("Sample snapshot")).toBeVisible();
  const playing = region.getByText(/\d+ playing/);
  await expect(playing.locator("strong")).toHaveCSS(
    "color",
    "rgb(61, 220, 132)",
  );
  await expect(playing).not.toHaveCSS("color", "rgb(61, 220, 132)");
  await region.getByRole("button", { name: "7d" }).click();
  const plot = region.getByRole("img", {
    name: /Average players online over 7d/,
  });
  await expect(plot).toBeVisible();
  await plot.focus();
  await plot.press("Home");
  await expect(
    region.getByText("avg. players", { exact: false }),
  ).toBeVisible();

  for (const width of [320, 390, 640, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect((await plot.boundingBox())!.height).toBeLessThan(90);
    await expect
      .poll(() => page.locator("html").evaluate((el) => el.scrollWidth))
      .toBe(width);
  }
});

test("live cards use the documented player endpoint and handle a missing route", async ({
  page,
  request,
}) => {
  const response = await request.get("/v1/servers");
  expect(response.ok()).toBeTruthy();
  const { servers }: import("../src/api/client").Schemas["ServerList"] =
    await response.json();
  const server = servers.find((entry) => entry.online && !entry.whitelist);
  test.skip(!server, "The API fixture has no online public server.");
  if (!server) return;

  const endpoint = `**/v1/servers/${encodeURIComponent(server.ip)}/${server.port}/players`;
  let requests = 0;
  await page.route(endpoint, async (route) => {
    requests += 1;
    await route.fulfill(
      requests === 1
        ? {
            json: {
              players: [
                {
                  steamid64: "76561199900000121",
                  name: "API player",
                  connected_seconds: 1840,
                },
              ],
            },
          }
        : { status: 404 },
    );
  });

  await page.goto("/servers");
  const card = page.getByRole("listitem").filter({
    has: page.getByRole("button", { name: `Copy ${serverAddress(server)}` }),
  });
  const count = card.getByRole("button", {
    name: /players, see who's playing/,
  });
  await count.click();
  const roster = page.getByRole("dialog", { name: server.hostname });
  await expect(
    roster.getByRole("link", { name: "API player" }),
  ).toHaveAttribute("href", "/players/76561199900000121");
  await expect(roster.getByText("30m", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(roster).toBeHidden();
  await count.click();
  await expect(
    roster.getByText("Player lists aren't available for servers yet."),
  ).toBeVisible();
  expect(requests).toBe(2);
});
