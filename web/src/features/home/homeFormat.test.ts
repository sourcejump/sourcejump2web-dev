import { expect, test } from "vitest";
import { onlineByActivity, type ListedServer } from "./homeFormat";

const server: ListedServer = {
  connected: true,
  hostname: "Example",
  ip: "192.0.2.1",
  last_seen_at: "2026-12-03T00:00:00Z",
  map: "bhop_example",
  map_has_page: true,
  max_slots: 24,
  online: true,
  players: 0,
  port: 27015,
  seen_minutes_ago: 0,
  whitelist: false,
};

test("Home shows only online servers and orders them by current player count", () => {
  const idle = { ...server, hostname: "Idle" };
  const busy = { ...server, hostname: "Busy", players: 8 };
  const offline = {
    ...server,
    hostname: "Offline",
    online: false,
    players: 24,
  };

  expect(onlineByActivity([idle, offline, busy])).toEqual([busy, idle]);
  expect(onlineByActivity([offline])).toEqual([]);
});
