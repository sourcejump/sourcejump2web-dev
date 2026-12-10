// Made-up badges for the badges mockup (`/dev/badges`), shaped like the API's answers might be. Requirements
// text is written here by hand; the real one is generated from each badge's rule (docs/plans/badges.md).
// Pictures are real: drawn by the API's renderer from `drawnPictures.json` into web/public/dev/badges/drawn/.
import type { Schemas } from "@/api/client";
import drawn from "./drawnPictures.json";

export type Category = "Maps" | "Records" | "Skill" | "Milestones" | "Special";
export const categories: Category[] = [
  "Maps",
  "Records",
  "Skill",
  "Milestones",
  "Special",
];

export type FrameDirection = "shapes" | "metals" | "both";

type Picture = {
  frame: Schemas["Frame"];
  material: Schemas["Material"];
  background: Schemas["Background"];
  emblem: number;
};
const rareShine: Partial<Record<Schemas["Material"], Schemas["Shine"]>> = {
  obsidian: "sweep",
  crystal: "sweep",
  holographic: "shift",
};

/** A mock badge's picture as the API would send it, pointing at the file its renderer drew. */
export function drawnArt(id: string): Schemas["BadgeArt"] {
  const picture = (drawn.pictures as Record<string, Picture>)[id];
  if (!picture) return { placeholder: "star", picture: null };
  return {
    placeholder: null,
    picture: {
      ...picture,
      url: `/dev/badges/drawn/${id}.webp`,
      shine: rareShine[picture.material] ?? "none",
    },
  };
}

/** One map a requirement names, with the viewer's finish on it if they have one. */
export interface RequiredMap {
  name: string;
  finish?: { time: string; style: string };
}

export type Requirement =
  | { kind: "maps"; text: string; maps: RequiredMap[]; total?: string }
  | {
      kind: "styles";
      text: string;
      map: string;
      styles: { style: string; time?: string }[];
    }
  | { kind: "tier"; text: string; mapCount: number; tier: number }
  | { kind: "count"; text: string; done: number; total: number }
  | { kind: "record"; text: string }
  | { kind: "manual"; text: string };

export type Earned =
  | {
      date: string;
      run: { id: number; map: string; style: string; time: string };
    }
  | { date: string; awardedBy: string; note: string };

export interface MockBadge {
  id: string;
  name: string;
  description: string;
  category: Category;
  holders: number;
  requirement: Requirement;
  earned?: Earned;
  /** Retired: stays on holders' profiles, gone from the badges page. */
  retired?: boolean;
}

/** Players with at least one 2.0 run, for rarity. */
export const playerCount = 4812;

/** "25.8%": the share of players with a 2.0 run who have it. */
export function rarity(badge: MockBadge): string {
  const share = (badge.holders / playerCount) * 100;
  return share < 0.1 ? "under 0.1%" : `${share.toFixed(share < 10 ? 1 : 0)}%`;
}

/** "1,240 players · 25.8%" */
export function holdersLine(badge: MockBadge): string {
  const players = badge.holders === 1 ? "player" : "players";
  return `${badge.holders.toLocaleString("en")} ${players} · ${rarity(badge)}`;
}

/** Players who earned it most recently, for the dialog. */
export const recentHolders = [
  { name: "kz_lynx", date: "2026-12-07" },
  { name: "mosquito", date: "2026-12-06" },
  { name: "w1ndy", date: "2026-12-04" },
  { name: "Pella", date: "2026-12-01" },
];

/**
 * The same badge as another signed-in player sees it on bhopper's profile: bhopper's earning stays, the
 * progress becomes the visitor's own (made up: about a third of the way).
 */
export function asVisitor(badge: MockBadge): MockBadge {
  const r = badge.requirement;
  const requirement: Requirement =
    r.kind === "maps"
      ? {
          ...r,
          total: undefined,
          maps: r.maps.map((m, i) => (i % 3 === 0 ? m : { name: m.name })),
        }
      : r.kind === "styles"
        ? {
            ...r,
            styles: r.styles.map((s, i) => (i < 2 ? s : { style: s.style })),
          }
        : r.kind === "count"
          ? { ...r, done: Math.floor(r.total / 3) }
          : r;
  return { ...badge, requirement, earned: undefined };
}

/** The map page mockup: bhop_lego2's badges and the sets it's in. */
export const mapPage = {
  name: "bhop_lego2",
  tier: 2,
  badges: ["lego-trilogy", "lego-sprint", "old-school"],
  sets: [
    { name: "Lego", maps: ["bhop_lego", "bhop_lego2", "bhop_lego3"] },
    { name: "Old school", maps: [] as string[] },
  ],
};

/** How far the viewer is, for badges with something to count. */
export function progress(
  badge: MockBadge,
): { done: number; total: number } | undefined {
  const r = badge.requirement;
  if (r.kind === "count") return { done: r.done, total: r.total };
  if (r.kind === "styles") {
    return {
      done: r.styles.filter((s) => s.time).length,
      total: r.styles.length,
    };
  }
  // A total-time rule is about the sum, not how many maps are finished.
  if (r.kind === "maps" && r.maps.length > 1 && !r.total) {
    return {
      done: r.maps.filter((m) => m.finish).length,
      total: r.maps.length,
    };
  }
  return undefined;
}

const oldSchool: RequiredMap[] = [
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
  "bhop_impulse",
  "bhop_it_nine-up",
  "bhop_kiwi_cwfx",
  "bhop_lego",
  "bhop_lego2",
  "bhop_letour",
  "bhop_mario_fixed",
  "bhop_militia",
  "bhop_mine",
  "bhop_monster_jam",
  "bhop_muchfast",
  "bhop_nacho_libre",
  "bhop_noobhop",
  "bhop_null",
  "bhop_ogel",
  "bhop_phoenix",
  "bhop_redwood",
  "bhop_sahara",
  "bhop_sandtrap",
  "bhop_skyline",
  "bhop_strafe_fix",
  "bhop_subsidence",
  "bhop_temple",
  "bhop_together",
  "bhop_tut_v2",
  "bhop_valley",
  "bhop_white",
  "bhop_wood",
  "bhop_xyz",
  "bhop_zaxx",
  "bhop_0000",
  "bhop_3d",
  "bhop_alley",
  "bhop_blackrockshooter",
  "bhop_classic",
  "bhop_dust",
  "bhop_easy_csstrikerz",
  "bhop_fly_lovers",
  "bhop_greenhouse",
  "bhop_hive",
].map((name, i) => ({
  name,
  finish:
    i % 5 === 3 || i > 40
      ? undefined
      : { time: `${20 + ((i * 7) % 60)}.${(i * 137) % 1000}`, style: "Normal" },
}));

export const mockBadges: MockBadge[] = [
  {
    id: "lego-trilogy",
    name: "Lego trilogy",
    description: "The three lego maps, on any style.",
    category: "Maps",
    holders: 1240,
    requirement: {
      kind: "maps",
      text: "Finish all 3 maps, each on any style",
      maps: [
        { name: "bhop_lego", finish: { time: "1:02.334", style: "Normal" } },
        { name: "bhop_lego2", finish: { time: "58.912", style: "Sideways" } },
        { name: "bhop_lego3", finish: { time: "1:14.070", style: "Normal" } },
      ],
    },
    earned: {
      date: "2026-11-21",
      run: { id: 4211, map: "bhop_lego3", style: "Normal", time: "1:14.070" },
    },
  },
  {
    id: "old-school",
    name: "Old school",
    description: "Every map in the Old school set.",
    category: "Maps",
    holders: 61,
    requirement: {
      kind: "maps",
      text: "Finish all 50 maps in Old school, each on any style",
      maps: oldSchool,
    },
  },
  {
    id: "arcane-every-style",
    name: "Arcane, every way",
    description: "bhop_arcane on every ranked style.",
    category: "Maps",
    holders: 38,
    requirement: {
      kind: "styles",
      text: "Finish bhop_arcane on all 9 ranked styles",
      map: "bhop_arcane",
      styles: [
        { style: "Normal", time: "4:51.008" },
        { style: "Scroll", time: "5:20.441" },
        { style: "Half-sideways" },
        { style: "Sideways", time: "6:02.913" },
        { style: "A/D-only" },
        { style: "W-only" },
        { style: "400 Velocity", time: "4:12.770" },
        { style: "Low Gravity" },
        { style: "Autosync" },
      ],
    },
  },
  {
    id: "monster-under-40",
    name: "Monster under 40",
    description: "bhop_monster_beta in under 40 seconds.",
    category: "Maps",
    holders: 402,
    requirement: {
      kind: "maps",
      text: "Finish bhop_monster_beta under 0:40 on any style",
      maps: [
        {
          name: "bhop_monster_beta",
          finish: { time: "37.418", style: "Normal" },
        },
      ],
    },
    earned: {
      date: "2026-11-30",
      run: {
        id: 4380,
        map: "bhop_monster_beta",
        style: "Normal",
        time: "37.418",
      },
    },
  },
  {
    id: "first-record",
    name: "World record",
    description: "A world record on any map and style.",
    category: "Records",
    holders: 288,
    requirement: {
      kind: "record",
      text: "Set a world record on any map, any style",
    },
    earned: {
      date: "2026-11-09",
      run: { id: 3907, map: "bhop_lego2", style: "Sideways", time: "58.912" },
    },
  },
  {
    id: "sideways-record",
    name: "Sideways record",
    description: "A world record on Sideways.",
    category: "Records",
    holders: 74,
    requirement: {
      kind: "record",
      text: "Set a world record on any map on Sideways",
    },
    earned: {
      date: "2026-11-09",
      run: { id: 3907, map: "bhop_lego2", style: "Sideways", time: "58.912" },
    },
  },
  {
    id: "record-collector",
    name: "Record collector",
    description: "Ten world records held at once.",
    category: "Records",
    holders: 19,
    requirement: {
      kind: "count",
      text: "Hold 10 world records at the same time, any styles",
      done: 3,
      total: 10,
    },
  },
  {
    id: "eazy-under-30",
    name: "Eazy under 30",
    description: "bhop_eazy in under 30 seconds.",
    category: "Skill",
    holders: 515,
    requirement: {
      kind: "maps",
      text: "Finish bhop_eazy under 0:30 on any style",
      maps: [
        { name: "bhop_eazy", finish: { time: "31.207", style: "Normal" } },
      ],
    },
  },
  {
    id: "lego-sprint",
    name: "Lego sprint",
    description: "All three lego maps adding up to under 3:00, on one style.",
    category: "Skill",
    holders: 140,
    requirement: {
      kind: "maps",
      text: "Finish all 3 maps on one style, totalling under 3:00",
      total: "3:15.316 on Normal",
      maps: [
        { name: "bhop_lego", finish: { time: "1:02.334", style: "Normal" } },
        { name: "bhop_lego2", finish: { time: "58.912", style: "Normal" } },
        { name: "bhop_lego3", finish: { time: "1:14.070", style: "Normal" } },
      ],
    },
  },
  {
    id: "tier-10",
    name: "Tier 10",
    description: "Any tier 10 map.",
    category: "Skill",
    holders: 96,
    requirement: {
      kind: "tier",
      text: "Finish any tier 10 map on any style",
      tier: 10,
      mapCount: 31,
    },
    earned: {
      date: "2026-12-02",
      run: { id: 4501, map: "bhop_arcane", style: "Normal", time: "4:51.008" },
    },
  },
  {
    id: "tier-10-sideways",
    name: "Tier 10 sideways",
    description: "Any tier 10 map on Sideways.",
    category: "Skill",
    holders: 7,
    requirement: {
      kind: "tier",
      text: "Finish any tier 10 map on Sideways",
      tier: 10,
      mapCount: 31,
    },
    earned: {
      date: "2026-12-05",
      run: {
        id: 4622,
        map: "bhop_arcane",
        style: "Sideways",
        time: "6:02.913",
      },
    },
  },
  {
    id: "hundred-finishes",
    name: "100 maps",
    description: "100 different maps finished.",
    category: "Milestones",
    holders: 820,
    requirement: {
      kind: "count",
      text: "Finish 100 different maps, on any styles",
      done: 100,
      total: 100,
    },
    earned: {
      date: "2026-11-18",
      run: { id: 4102, map: "bhop_frost", style: "Normal", time: "44.120" },
    },
  },
  {
    id: "thousand-finishes",
    name: "1000 maps",
    description: "1000 different maps finished.",
    category: "Milestones",
    holders: 12,
    requirement: {
      kind: "count",
      text: "Finish 1000 different maps, on any styles",
      done: 164,
      total: 1000,
    },
  },
  {
    id: "w-only-25",
    name: "W-only 25",
    description: "25 maps on W-only.",
    category: "Milestones",
    holders: 133,
    requirement: {
      kind: "count",
      text: "Finish 25 different maps on W-only",
      done: 25,
      total: 25,
    },
    earned: {
      date: "2026-11-25",
      run: { id: 4290, map: "bhop_eazy", style: "W-only", time: "52.661" },
    },
  },
  {
    id: "old-site-first",
    name: "Old site #1",
    description: "First place overall on the old SourceJump.",
    category: "Special",
    holders: 9,
    requirement: { kind: "manual", text: "Awarded by staff" },
    earned: {
      date: "2026-11-02",
      awardedBy: "nova",
      note: "First place overall on the old site's final ranking",
    },
  },
  {
    id: "public-test",
    name: "Public test",
    description: "Played during the 2.0 public test.",
    category: "Special",
    holders: 640,
    requirement: { kind: "manual", text: "Awarded by staff" },
    earned: {
      date: "2026-11-05",
      awardedBy: "nova",
      note: "Ran on a public test server before launch",
    },
  },
  {
    id: "summer-cup",
    name: "Summer cup 2026",
    description: "Played in the 2026 summer cup.",
    category: "Special",
    holders: 212,
    retired: true,
    requirement: { kind: "manual", text: "Awarded by staff" },
    earned: {
      date: "2026-08-30",
      awardedBy: "nova",
      note: "Finished the cup's final round",
    },
  },
];

/** The owner's chosen order on their profile; earned badges not listed follow by date. */
export const profileOrder = [
  "tier-10-sideways",
  "old-site-first",
  "first-record",
  "tier-10",
  "lego-trilogy",
  "sideways-record",
  "monster-under-40",
  "w-only-25",
  "hundred-finishes",
  "public-test",
  "summer-cup",
];
