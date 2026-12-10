// Made-up data for the badges staff mockup (`/dev/badges/staff`): maps, map sets, categories, badges with
// their rules, players and staff log lines, shaped like the API's answers might be.
import type { Rule } from "./mockRule";

export const rankedStyles = [
  { key: "normal", name: "Normal" },
  { key: "scroll", name: "Scroll" },
  { key: "hsw", name: "Half-sideways" },
  { key: "sw", name: "Sideways" },
  { key: "ad", name: "A/D-only" },
  { key: "w", name: "W-only" },
  { key: "400vel", name: "400 Velocity" },
  { key: "lowgrav", name: "Low Gravity" },
  { key: "autosync", name: "Autosync" },
];

export interface MockMap {
  id: number;
  name: string;
  /** Main track's tier; the mock's tier count is 10. */
  tier: number;
  bonuses: number;
}

const mapNames = [
  "bhop_aoki",
  "bhop_arcane",
  "bhop_areaportal",
  "bhop_cartoons",
  "bhop_cobblestone",
  "bhop_danmark",
  "bhop_eazy",
  "bhop_exodus",
  "bhop_forest",
  "bhop_frost",
  "bhop_haddock",
  "bhop_impulse",
  "bhop_kiwi_cwfx",
  "bhop_lego",
  "bhop_lego2",
  "bhop_lego3",
  "bhop_letour",
  "bhop_mario_fixed",
  "bhop_militia",
  "bhop_monster_beta",
  "bhop_monster_jam",
  "bhop_muchfast",
  "bhop_nacho_libre",
  "bhop_null",
  "bhop_ogel",
  "bhop_redwood",
  "bhop_sahara",
  "bhop_skyline",
  "bhop_temple",
  "bhop_together",
  "bhop_valley",
  "bhop_white",
  "bhop_zaxx",
];

export const maps: MockMap[] = mapNames.map((name, i) => ({
  id: 100 + i,
  name,
  tier: 1 + ((i * 7) % 10),
  bonuses: i % 4,
}));

export const mapId = (name: string) => maps.find((m) => m.name === name)!.id;

export interface MockMapSet {
  id: number;
  name: string;
  description?: string;
  maps: string[];
}

export const mapSets: MockMapSet[] = [
  {
    id: 1,
    name: "Lego",
    description: "The lego series.",
    maps: ["bhop_lego", "bhop_lego2", "bhop_lego3"],
  },
  {
    id: 2,
    name: "Old school",
    description: "Maps from the first years of the old site.",
    maps: [
      "bhop_aoki",
      "bhop_areaportal",
      "bhop_cartoons",
      "bhop_cobblestone",
      "bhop_danmark",
      "bhop_eazy",
      "bhop_exodus",
      "bhop_forest",
      "bhop_frost",
      "bhop_haddock",
      "bhop_militia",
      "bhop_mario_fixed",
    ],
  },
  {
    id: 3,
    name: "Monster",
    maps: ["bhop_monster_beta", "bhop_monster_jam"],
  },
];

export interface MockCategory {
  id: number;
  name: string;
}

export const categories: MockCategory[] = [
  { id: 1, name: "Maps" },
  { id: 2, name: "Records" },
  { id: 3, name: "Skill" },
  { id: 4, name: "Milestones" },
  { id: 5, name: "Special" },
];

/** The placeholder pictures until the art script draws real ones (slice 5): an icon in a plain frame. */
export const placeholders = [
  "map",
  "trophy",
  "timer",
  "layers",
  "flag",
  "star",
  "award",
  "rocket",
] as const;
export type Placeholder = (typeof placeholders)[number];

export interface StaffBadge {
  id: number;
  name: string;
  description: string;
  categoryId: number;
  rule: Rule;
  /** The art script's input; until slice 5 only a placeholder icon. */
  art: { placeholder: Placeholder };
  holders: number;
  retired?: { at: string; by: string };
}

export const staffBadges: StaffBadge[] = [
  {
    id: 1,
    name: "Lego trilogy",
    description: "The three lego maps, on any style.",
    categoryId: 1,
    art: { placeholder: "layers" },
    holders: 1240,
    rule: {
      kind: "finish",
      maps: { kind: "set", set_id: 1 },
      style: { kind: "any" },
      track: { kind: "main" },
      goal: { kind: "all", under_ms: null },
    },
  },
  {
    id: 2,
    name: "Old school",
    description: "Every map in the Old school set.",
    categoryId: 1,
    art: { placeholder: "map" },
    holders: 61,
    rule: {
      kind: "finish",
      maps: { kind: "set", set_id: 2 },
      style: { kind: "any" },
      track: { kind: "main" },
      goal: { kind: "all", under_ms: null },
    },
  },
  {
    id: 3,
    name: "Arcane, every way",
    description: "bhop_arcane on every ranked style.",
    categoryId: 1,
    art: { placeholder: "star" },
    holders: 38,
    rule: {
      kind: "finish",
      maps: { kind: "map", map_id: 101 },
      style: { kind: "every_ranked" },
      track: { kind: "main" },
      goal: { kind: "one", under_ms: null },
    },
  },
  {
    id: 4,
    name: "Monster under 40",
    description: "bhop_monster_beta in under 40 seconds.",
    categoryId: 3,
    art: { placeholder: "timer" },
    holders: 402,
    rule: {
      kind: "finish",
      maps: { kind: "map", map_id: 119 },
      style: { kind: "any" },
      track: { kind: "main" },
      goal: { kind: "one", under_ms: 40_000 },
    },
  },
  {
    id: 5,
    name: "World record",
    description: "A world record on any map and style.",
    categoryId: 2,
    art: { placeholder: "trophy" },
    holders: 288,
    rule: {
      kind: "record",
      maps: { kind: "any" },
      style: { kind: "any" },
      track: { kind: "main" },
      count: 1,
      when: "set",
    },
  },
  {
    id: 6,
    name: "Record collector",
    description: "Ten world records held at once.",
    categoryId: 2,
    art: { placeholder: "award" },
    holders: 14,
    rule: {
      kind: "record",
      maps: { kind: "any" },
      style: { kind: "any" },
      track: { kind: "any" },
      count: 10,
      when: "held_at_once",
    },
  },
  {
    id: 7,
    name: "Hundred",
    description: "100 different maps finished.",
    categoryId: 4,
    art: { placeholder: "flag" },
    holders: 733,
    rule: {
      kind: "finish",
      maps: { kind: "any" },
      style: { kind: "any" },
      track: { kind: "main" },
      goal: { kind: "at_least", n: 100, under_ms: null },
    },
  },
  {
    id: 8,
    name: "Old site first",
    description: "Held the first place on the old site's overall ranking.",
    categoryId: 5,
    art: { placeholder: "rocket" },
    holders: 3,
    rule: { kind: "manual" },
  },
  {
    id: 9,
    name: "Public test",
    description: "Played during the 2.0 public test.",
    categoryId: 5,
    art: { placeholder: "star" },
    holders: 112,
    rule: { kind: "manual" },
    retired: { at: "2026-12-03", by: "nova" },
  },
];

export interface MockPlayer {
  steamid64: string;
  name: string;
  country?: string;
}

export const players: MockPlayer[] = [
  { steamid64: "76561199900000001", name: "nova" },
  { steamid64: "76561198012345678", name: "kiwi" },
  { steamid64: "76561198087654321", name: "sandtrap" },
  { steamid64: "76561197960287930", name: "gaben fan" },
  { steamid64: "76561198155512345", name: "strafe.exe" },
  { steamid64: "76561198200000042", name: "zaxx" },
  { steamid64: "76561198033300011", name: "hsw enjoyer" },
  { steamid64: "76561198444455566", name: "lowgrav" },
];

/** Players who already have "Old site first", for the bulk award's "has it already" line. */
export const oldSiteFirstHolders = ["76561198012345678"];

export interface MockLogLine {
  actor: string;
  /** What happened, after the actor's name. */
  text: string;
  note?: string;
  since: string;
}

export const staffLog: MockLogLine[] = [
  {
    actor: "nova",
    text: "awarded Old site first to 3 players",
    note: "Top 3 of the old site's overall ranking on its last day.",
    since: "12 min ago",
  },
  {
    actor: "nova",
    text: "added bhop_lego3 to the map set Lego",
    since: "1 h ago",
  },
  {
    actor: "kiwi",
    text: "edited Monster under 40: rule, from under 0:45 to under 0:40",
    since: "3 h ago",
  },
  {
    actor: "nova",
    text: "removed World record from strafe.exe",
    note: "Record set on a server with a broken zone; run invalidated separately.",
    since: "yesterday",
  },
  { actor: "nova", text: "retired Public test", since: "4 days ago" },
  {
    actor: "kiwi",
    text: "created Arcane, every way in Maps",
    since: "6 days ago",
  },
];
