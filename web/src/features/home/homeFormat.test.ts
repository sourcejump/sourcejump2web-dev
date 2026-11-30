import { describe, expect, it } from "vitest";
import {
  byActivity,
  connectHref,
  latestPerMap,
  type ListedServer,
  type RecentRun,
  runMapHref,
} from "./homeFormat";

describe("home links and ordering", () => {
  it("links a record to the exact map, style and bonus board", () => {
    expect(
      runMapHref({ map: "bhop_a#b", style: "half & sideways", track: 2 }),
    ).toBe("/maps/bhop_a%23b?style=half+%26+sideways&track=2");
    expect(runMapHref({ map: "bhop_a", style: "auto", track: 0 })).toBe(
      "/maps/bhop_a?style=auto",
    );
  });

  it("builds Steam join links for both address families", () => {
    expect(connectHref({ ip: "192.0.2.10", port: 27015 })).toBe(
      "steam://connect/192.0.2.10:27015",
    );
    expect(connectHref({ ip: "2001:db8::10", port: 27015 })).toBe(
      "steam://connect/[2001:db8::10]:27015",
    );
  });

  it("takes the first record per map, preserving recency", () => {
    const runs = [
      { map: "bhop_a", run_id: 4 },
      { map: "bhop_a", run_id: 3 },
      { map: "bhop_b", run_id: 2 },
      { map: "bhop_c", run_id: 1 },
    ] as RecentRun[];
    expect(latestPerMap(runs, 2).map((run) => run.run_id)).toEqual([4, 2]);
  });

  it("shows busiest online servers first without changing shared API data", () => {
    const servers = [
      { hostname: "offline", online: false, players: 30 },
      { hostname: "quiet", online: true, players: 1 },
      { hostname: "busy", online: true, players: 12 },
    ] as ListedServer[];

    expect(byActivity(servers).map((server) => server.hostname)).toEqual([
      "busy",
      "quiet",
      "offline",
    ]);
    expect(servers[0]?.hostname).toBe("offline");
  });
});
