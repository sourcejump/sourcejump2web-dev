// Online player counts use text color and server availability uses a separate status dot.
import { expect, test } from "@playwright/test";
import type { Schemas } from "../src/api/client";

test("the footer colors the player count and marks servers up separately", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const response = await request.get("/v1/servers");
  expect(response.ok()).toBe(true);
  const { servers } = (await response.json()) as {
    servers: Schemas["ListedServer"][];
  };
  const online = servers.filter((server) => server.online);
  const players = online.reduce((total, server) => total + server.players, 0);
  const count = new Intl.NumberFormat("en").format(players);
  await page.goto("/dev/ui");
  const footer = page.getByRole("contentinfo");
  const playerLink = footer.getByRole("link", {
    name: `${count} online`,
    exact: true,
  });
  await expect(playerLink.getByText(count, { exact: true })).toHaveCSS(
    "color",
    players ? "rgb(61, 220, 132)" : "rgb(240, 106, 106)",
  );
  await expect(playerLink.locator("[aria-hidden]")).toHaveCount(0);
  const serversUp = footer
    .getByText(`${online.length} servers up`, { exact: true })
    .locator("..");
  await expect(serversUp.locator("[aria-hidden]")).toHaveCSS(
    "background-color",
    online.length ? "rgb(61, 220, 132)" : "rgb(240, 106, 106)",
  );
});
