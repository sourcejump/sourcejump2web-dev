// A stand-in for the API's badge rule (`api/crates/api/src/badges/rule.rs`), its requirements text
// (`requirements.rs`) and its check, so the staff mockup's preview reacts to the dropdowns. The real editor
// asks the API for all three; nothing here is used outside `/dev/badges/staff`.
import { mapSets, maps, rankedStyles } from "./mockStaff";

export type Maps =
  | { kind: "map"; map_id: number }
  | { kind: "set"; set_id: number }
  | { kind: "tiers"; min: number; max: number }
  | { kind: "any" };

export type Style =
  | { kind: "any" }
  | { kind: "is"; style: string }
  | { kind: "same" }
  | { kind: "every_ranked" };

export type Track =
  | { kind: "main" }
  | { kind: "bonus"; n: number }
  | { kind: "any_bonus" }
  | { kind: "any" };

export type Goal =
  | { kind: "one"; under_ms: number | null }
  | { kind: "all"; under_ms: number | null }
  | { kind: "at_least"; n: number; under_ms: number | null }
  | { kind: "total"; under_ms: number };

export type Rule =
  | { kind: "finish"; maps: Maps; style: Style; track: Track; goal: Goal }
  | {
      kind: "record";
      maps: Maps;
      style: Style;
      track: Track;
      count: number;
      when: "set" | "held_at_once";
    }
  | { kind: "all"; rules: Rule[] }
  | { kind: "any"; rules: Rule[] }
  | { kind: "manual" };

export const MAX_DEPTH = 3;
const MAX_PARTS = 10;

export function newFinish(): Rule {
  return {
    kind: "finish",
    maps: { kind: "any" },
    style: { kind: "any" },
    track: { kind: "main" },
    goal: { kind: "one", under_ms: null },
  };
}

export function newRecord(): Rule {
  return {
    kind: "record",
    maps: { kind: "any" },
    style: { kind: "any" },
    track: { kind: "main" },
    count: 1,
    when: "set",
  };
}

// ---- Check: the same reasons, in the same words, as `Rule::check`. ----

export function check(rule: Rule, depth = 1): string | null {
  switch (rule.kind) {
    case "finish":
      return (
        checkMaps(rule.maps) ??
        checkTrack(rule.track) ??
        checkGoal(rule.goal, rule.maps, rule.style, rule.track)
      );
    case "record":
      return (
        checkMaps(rule.maps) ??
        checkTrack(rule.track) ??
        (rule.count < 1 ? "a record rule needs a count of at least 1" : null)
      );
    case "all":
    case "any": {
      if (depth >= MAX_DEPTH) return `rules nest at most ${MAX_DEPTH} deep`;
      if (rule.rules.length < 2 || rule.rules.length > MAX_PARTS) {
        return `"all" and "any" take 2 to ${MAX_PARTS} rules`;
      }
      for (const part of rule.rules) {
        const error = check(part, depth + 1);
        if (error) return error;
      }
      return null;
    }
    case "manual":
      return null;
  }
}

function checkMaps(maps: Maps): string | null {
  if (
    maps.kind === "tiers" &&
    (maps.min < 1 || maps.min > maps.max || maps.max > 100)
  ) {
    return "a tier range runs from tier 1 up to 100 at most, lowest first";
  }
  return null;
}

function checkTrack(track: Track): string | null {
  return track.kind === "bonus" && track.n < 1
    ? "bonuses are numbered from 1"
    : null;
}

function checkGoal(
  goal: Goal,
  maps: Maps,
  style: Style,
  track: Track,
): string | null {
  if (goal.kind !== "total" && goal.under_ms === 0) {
    return "a time limit must be above 0";
  }
  if (goal.kind === "at_least" && goal.n < 1) {
    return '"at least" needs at least 1 map';
  }
  if (goal.kind === "at_least" && goal.n > 1 && maps.kind === "map") {
    return "one map can't be finished more than once as different maps";
  }
  if (goal.kind === "all" && maps.kind === "any") {
    return '"all maps" needs a map, a set or a tier range';
  }
  if (goal.kind === "total") {
    if (goal.under_ms === 0) return "a time limit must be above 0";
    if (maps.kind !== "map" && maps.kind !== "set") {
      return "a total time needs a map or a set";
    }
    if (style.kind === "any") return "a total time needs one style";
    if (track.kind !== "main" && track.kind !== "bonus") {
      return "a total time needs the main track or one bonus";
    }
  }
  return null;
}

// ---- Requirements text: a port of `requirements.rs`. ----

export function requirements(rule: Rule): string {
  switch (rule.kind) {
    case "finish":
      return finishText(rule.maps, rule.style, rule.track, rule.goal);
    case "record":
      return recordText(rule);
    case "all":
      return `All of: ${rule.rules.map(requirements).join("; ")}`;
    case "any":
      return `One of: ${rule.rules.map(requirements).join("; ")}`;
    case "manual":
      return "Awarded by staff";
  }
}

const mapName = (id: number) =>
  maps.find((m) => m.id === id)?.name ?? "an unknown map";
const setOf = (id: number) => mapSets.find((s) => s.id === id);

function finishText(maps: Maps, style: Style, track: Track, goal: Goal) {
  const several =
    maps.kind === "map" || goal.kind === "one"
      ? false
      : goal.kind === "at_least"
        ? goal.n > 1
        : true;
  let subject: string;
  if (maps.kind === "map") subject = mapName(maps.map_id);
  else if (maps.kind === "set") {
    const set = setOf(maps.set_id);
    const name = set?.name ?? "an unknown set";
    if (goal.kind === "one") subject = `any map in ${name}`;
    else if (goal.kind === "at_least")
      subject = `${differentMaps(goal.n)} in ${name}`;
    else
      subject =
        set?.maps.length === 1
          ? `the map in ${name}`
          : `all ${set?.maps.length ?? 0} maps in ${name}`;
  } else if (maps.kind === "tiers") {
    const t = tiers(maps.min, maps.max);
    if (goal.kind === "one") subject = `any ${t} map`;
    else if (goal.kind === "at_least")
      subject = `${differentMaps(goal.n)} of ${t}`;
    else subject = `every ${t} map`;
  } else {
    subject = goal.kind === "at_least" ? differentMaps(goal.n) : "any map";
  }
  let text = `Finish ${subject}${trackText(track)}`;
  if (goal.kind === "total") {
    text += styleText(style, false);
    text += `, totalling under ${limit(goal.under_ms)}`;
  } else {
    if (goal.under_ms != null) {
      text += `${several ? " each" : ""} under ${limit(goal.under_ms)}`;
    }
    text += styleText(style, several);
  }
  return text;
}

function recordText(rule: Extract<Rule, { kind: "record" }>) {
  const { maps, count, when, track, style } = rule;
  let text =
    when === "set"
      ? count === 1
        ? "Set a world record"
        : `Set world records on ${count} different boards`
      : count === 1
        ? "Hold a world record"
        : `Hold ${count} world records at the same time`;
  if (maps.kind === "map") text += ` on ${mapName(maps.map_id)}`;
  else if (maps.kind === "set")
    text += ` on maps in ${setOf(maps.set_id)?.name ?? "an unknown set"}`;
  else if (maps.kind === "tiers")
    text += ` on ${tiers(maps.min, maps.max)} maps`;
  else if (count === 1) text += " on any map";
  text += trackText(track);
  text +=
    style.kind === "any"
      ? count === 1
        ? ", any style"
        : ", any styles"
      : styleText(style, count > 1);
  return text;
}

const differentMaps = (n: number) =>
  n === 1 ? "1 map" : `${n} different maps`;
const tiers = (min: number, max: number) =>
  min === max ? `tier ${min}` : `tier ${min}–${max}`;

function trackText(track: Track) {
  switch (track.kind) {
    case "main":
      return "";
    case "bonus":
      return ` (bonus ${track.n})`;
    case "any_bonus":
      return " (a bonus)";
    case "any":
      return " (main or a bonus)";
  }
}

function styleText(style: Style, several: boolean) {
  switch (style.kind) {
    case "any":
      return several ? ", on any styles" : " on any style";
    case "is":
      return ` on ${rankedStyles.find((s) => s.key === style.style)?.name ?? style.style}`;
    case "same":
      return " on one style";
    case "every_ranked":
      return ` on all ${rankedStyles.length} ranked styles`;
  }
}

/** `0:40`, `3:00`, `1:02.500`. */
export function limit(ms: number) {
  const fraction = ms % 1000;
  const seconds = Math.floor(ms / 1000);
  const s = seconds % 60;
  const m = Math.floor(seconds / 60) % 60;
  const h = Math.floor(seconds / 3600);
  const clock =
    h > 0
      ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
      : `${m}:${String(s).padStart(2, "0")}`;
  return fraction === 0
    ? clock
    : `${clock}.${String(fraction).padStart(3, "0")}`;
}

/** Reads "0:40", "40", "1:02.5" as milliseconds; `null` for empty, `NaN` for anything else. */
export function parseLimit(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const match = /^(?:(\d+):)?(\d{1,2})(?:\.(\d{1,3}))?$/.exec(trimmed);
  if (!match) return NaN;
  const [, m = "0", s, f = ""] = match;
  return (Number(m) * 60 + Number(s)) * 1000 + Number(f.padEnd(3, "0"));
}

// ---- Qualifying count: made up. The API counts it with the rule's everyone-query. ----

/** Players with at least one 2.0 run. */
export const activePlayers = 4812;

export function qualifyingCount(rule: Rule): number {
  switch (rule.kind) {
    case "manual":
      return 0;
    case "all":
      return Math.round(Math.min(...rule.rules.map(qualifyingCount)) * 0.6);
    case "any":
      return Math.min(
        activePlayers,
        rule.rules.map(qualifyingCount).reduce((a, b) => a + b, 0),
      );
    case "record": {
      const base = rule.when === "set" ? 288 : 41;
      return Math.max(
        0,
        Math.round(
          (base * mapsShare(rule.maps) * styleShare(rule.style)) /
            Math.sqrt(rule.count),
        ),
      );
    }
    case "finish": {
      let n = activePlayers * mapsShare(rule.maps) * styleShare(rule.style);
      if (rule.track.kind !== "main" && rule.track.kind !== "any") n *= 0.4;
      const goal = rule.goal;
      if (goal.kind === "all") n *= 0.08;
      if (goal.kind === "at_least") n /= Math.max(1, goal.n / 3);
      if (goal.kind === "total") n *= 0.03;
      if (goal.kind !== "total" && goal.under_ms != null) {
        n *= Math.min(1, goal.under_ms / 90_000);
      }
      return Math.max(0, Math.round(n));
    }
  }
}

function mapsShare(maps: Maps) {
  switch (maps.kind) {
    case "any":
      return 1;
    case "map":
      return 0.31;
    case "set":
      return 0.42;
    case "tiers":
      return Math.max(0.02, 0.9 - (maps.min - 1) * 0.1);
  }
}

function styleShare(style: Style) {
  switch (style.kind) {
    case "any":
    case "same":
      return 1;
    case "is":
      return style.style === "normal" ? 0.95 : 0.18;
    case "every_ranked":
      return 0.012;
  }
}
