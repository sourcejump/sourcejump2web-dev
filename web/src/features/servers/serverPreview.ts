import type { Schemas } from "@/api/client";
import type { ServerPlayer } from "@/features/home/ServerPlayers";
import { serverAddress } from "./serverAddressFormat";
import type { ServerPreview } from "./ServerRows";

type Server = Schemas["ListedServer"];
type Range = Schemas["ActivityRange"];

function cover(id: number, map: string, key: string): Schemas["MapImage"] {
  const path = `https://files.sourcejump.net/maps/${map}/${key}`;
  return {
    id,
    url: `${path}-1920.webp`,
    thumbnail_url: `${path}-480.webp`,
    focus: 50,
  };
}

const images = {
  asleep: cover(14718, "bhop_stref_asleep", "ff3ec3ccb60a"),
  sandtrap: cover(13253, "bhop_sandtrap3", "85f1fca2a5b8"),
  vova: cover(16276, "bhop_vova_1", "6d1e586b1cfb"),
  overthinker: cover(11626, "bhop_overthinker", "f1265d4f3ded"),
};

const people: ServerPlayer[] = [
  {
    steamid64: "76561199900000121",
    name: "drift",
    country_code: "US",
    connected_seconds: 3840,
  },
  {
    steamid64: "76561199900000122",
    name: "moss",
    country_code: "CA",
    connected_seconds: 745,
  },
  {
    steamid64: "76561199900000123",
    name: "chord",
    country_code: "GB",
    connected_seconds: 410,
  },
  { steamid64: "76561199900000124", name: "loom", connected_seconds: 34 },
];

export function serverPreview() {
  const now = Date.now();
  function example(
    info: Pick<Server, "ip" | "hostname"> & Partial<Server>,
  ): Server {
    const minutes = info.seen_minutes_ago ?? 2;
    return {
      port: 27015,
      country_code: "US",
      map: "bhop_stref_asleep",
      map_has_page: true,
      map_image: images.asleep,
      online: true,
      connected: true,
      whitelist: false,
      players: 0,
      max_slots: 24,
      ...info,
      seen_minutes_ago: minutes,
      last_seen_at: new Date(now - minutes * 60_000).toISOString(),
    };
  }

  const full = example({
    ip: "192.0.2.10",
    hostname: "North America · Main",
    players: 4,
    max_slots: 4,
  });
  const community = example({
    ip: "198.51.100.24",
    hostname: "Europe · Community",
    country_code: "DE",
    map: "bhop_sandtrap3",
    map_image: images.sandtrap,
    connected: false,
    players: 2,
  });
  const workshop = example({
    ip: "203.0.113.12",
    hostname: "Asia · Workshop",
    country_code: "SG",
    map: "bhop_workshop_test",
    map_has_page: false,
    map_image: null,
    players: 1,
  });
  const practice = example({
    ip: "203.0.113.16",
    hostname: "Oceania · Practice",
    country_code: "AU",
    map: "bhop_vova_1",
    map_image: images.vova,
  });
  const rosterError = example({
    ip: "192.0.2.28",
    hostname: "North America · Bonus",
    map: "bhop_overthinker",
    map_image: images.overthinker,
    players: 1,
  });
  const offline = example({
    ip: "198.51.100.32",
    hostname: "Europe · Classic",
    country_code: "FR",
    map: "bhop_overthinker",
    map_image: images.overthinker,
    online: false,
    seen_minutes_ago: 55,
  });
  const offlineCommunity = example({
    ip: "2001:db8::20",
    hostname: "Community · IPv6",
    country_code: null,
    online: false,
    connected: false,
    seen_minutes_ago: 145,
  });
  const whitelist = example({
    ip: "203.0.113.30",
    hostname: "Oceania · Invitational",
    country_code: "AU",
    map: "bhop_vova_1",
    map_image: images.vova,
    whitelist: true,
    players: 2,
  });
  const staffOnly = example({
    ip: "192.0.2.44",
    hostname: "North America · Testing",
    connected: false,
  });
  const listedAt = new Date(now - 86_400_000).toISOString();
  const preview: ServerPreview = {
    rosters: {
      [serverAddress(full)]: { state: "loaded", players: people },
      [serverAddress(community)]: {
        state: "loaded",
        players: people.slice(0, 2),
      },
      [serverAddress(workshop)]: { state: "unavailable" },
      [serverAddress(practice)]: { state: "loaded", players: [] },
      [serverAddress(rosterError)]: { state: "failed" },
      [serverAddress(whitelist)]: { state: "loaded", players: people.slice(2) },
      [serverAddress(staffOnly)]: { state: "loaded", players: [] },
    },
    staffCases: [
      {
        address: serverAddress(staffOnly),
        server: staffOnly,
        report: {
          compliant: false,
          problems: ["Ruleset version differs"],
          plugin_version: "0.0.0",
          sourcemod_version: "1.12",
          shavit_version: "3.3",
          plugins: [],
        },
      },
      { address: "192.0.2.50:27015", listing: { listed_at: listedAt } },
    ],
  };

  function activity(
    range: Range,
    bucket: number,
    count: number,
  ): Schemas["ServerActivity"] {
    const ms = bucket * 60_000;
    const end = Math.floor(now / ms) * ms;
    return {
      range,
      bucket_minutes: bucket,
      points: Array.from({ length: count }, (_, i) => ({
        at: new Date(end - (count - i) * ms).toISOString(),
        servers: 4 + (i % 11 > 3 ? 2 : 0),
        players: Math.round(7 + 4 * Math.sin(i / 7) + 2 * Math.cos(i / 2.8)),
      })),
    };
  }

  return {
    servers: [
      full,
      community,
      workshop,
      rosterError,
      practice,
      offline,
      offlineCommunity,
      whitelist,
    ],
    activity: {
      day: activity("day", 20, 72),
      week: activity("week", 120, 84),
      month: activity("month", 480, 90),
      year: activity("year", 1440, 365),
    },
    preview,
  };
}
