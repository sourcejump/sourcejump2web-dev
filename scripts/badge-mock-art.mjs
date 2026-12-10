// Draws the mock badge pictures for /dev/badges: every badge in three frame directions, plus a showcase of frame
// materials and backgrounds, so the lead can compare them. A stand-in for slice 5's art script
// (docs/plans/badges.md): SVG here, so frames are quick to change; the real pipeline composites emblems into
// WebP files for storage, and the site adds the moving shine with CSS.
//
// usage (from the repo root): node scripts/badge-mock-art.mjs
// Emblems are generated pictures from web/public/dev/badges/emblems/small/ where one exists, else Lucide icons; map badges embed the square crops in
// web/public/dev/badges/source/.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "web/public/dev/badges");
const icons = join(root, "web/node_modules/lucide-react/dist/esm/icons");

// Every mock badge: its kind (the frame's shape), its material (the frame's finish), its emblem (a Lucide icon
// name, or a map whose picture fills the frame) and optionally a background pattern. Ids match
// `web/src/app/dev/badges/mockBadges.ts`.
const badges = [
  { id: "lego-trilogy", kind: "map", material: "bronze", icon: "toy-brick" },
  { id: "old-school", kind: "map", material: "gold", icon: "castle", field: "rays" },
  { id: "arcane-every-style", kind: "map", material: "ruby", map: "bhop_arcane" },
  { id: "monster-under-40", kind: "map", material: "silver", map: "bhop_monster_beta" },
  { id: "first-record", kind: "record", material: "gold", icon: "crown" },
  { id: "sideways-record", kind: "record", material: "gold", icon: "move-horizontal" },
  { id: "record-collector", kind: "record", material: "holographic", icon: "trophy", field: "stars" },
  { id: "eazy-under-30", kind: "skill", material: "silver", icon: "timer" },
  { id: "lego-sprint", kind: "skill", material: "gold", icon: "hourglass" },
  { id: "tier-10", kind: "skill", material: "gold", icon: "mountain" },
  { id: "tier-10-sideways", kind: "skill", material: "crystal", icon: "mountain-snow" },
  { id: "hundred-finishes", kind: "milestone", material: "bronze", icon: "flag" },
  { id: "thousand-finishes", kind: "milestone", material: "emerald", icon: "layers" },
  { id: "w-only-25", kind: "milestone", material: "silver", icon: "arrow-up" },
  { id: "old-site-first", kind: "special", material: "obsidian", icon: "rotate-ccw-clock", field: "rays" },
  { id: "public-test", kind: "special", material: "bronze", icon: "flask-conical" },
];

// Frame finishes. `rim` runs light to dark across the frame; `field` is the background's centre and edge;
// `facets` cuts the frame into light and dark planes like a gem; `sheen` lays a soft band of light across it;
// `prism` splits the frame into rainbow facets; `shine` sweeps a highlight over the whole badge now and then; `hue` slowly cycles the frame's colours.
const navy = ["#25365a", "#0a1120"];
const materials = {
  bronze: { rim: ["#f6c79c", "#b9763f", "#5e3216"] },
  silver: { rim: ["#f5f8fc", "#a9b4c4", "#4f5a6c"] },
  gold: { rim: ["#fff3b8", "#e3b03c", "#7d5010"] },
  platinum: { rim: ["#e4fcff", "#6fd8ee", "#16627a"] },
  emerald: {
    rim: ["#d2ffe9", "#34d68f", "#0b6a43", "#03321e"],
    field: ["#11402f", "#03130d"],
    facets: true,
  },
  ruby: {
    rim: ["#ffd3db", "#ff4565", "#9a1230", "#4a0614"],
    field: ["#45101d", "#140409"],
    facets: true,
  },
  sapphire: {
    rim: ["#dbe7ff", "#4683ff", "#173a9e", "#0a1a4d"],
    field: ["#162a66", "#060b22"],
    facets: true,
  },
  obsidian: {
    rim: ["#7d6aa6", "#2a2140", "#0c0912", "#3a2d58", "#0c0912"],
    field: ["#1d1630", "#050308"],
    emblem: "#d9c9ff",
    glow: "#8b6cff",
    sheen: true,
  },
  crystal: {
    rim: ["#ffffff", "#d9f7ff", "#93dcf2", "#f0fcff", "#5fb6d4"],
    field: ["#2c5576", "#0b1a2c"],
    emblem: "#ffffff",
    glow: "#7fdcff",
    facets: true,
    shine: true,
  },
  iridescent: {
    rim: ["#ffd1f0", "#ffe9a8", "#b9ffd9", "#a8e8ff", "#d8b9ff", "#ffc2e0"],
    field: ["#2d2656", "#0b0a1c"],
    emblem: "#fff6ff",
    glow: "#d8a8ff",
    shine: true,
  },
  holographic: {
    rim: ["#ff9ad5", "#ffe08a", "#8affc1", "#7fd8ff", "#b18cff", "#ff9ad5"],
    field: ["#272052", "#08071a"],
    emblem: "#ffffff",
    glow: "#b18cff",
    prism: true,
    shine: true,
    hue: true,
  },
};

// Frame outlines in a 128 × 128 box, centred on (64, 64) so they scale about the middle. Each is one element.
function polygon(sides, radius, rotation) {
  return Array.from({ length: sides }, (_, i) => {
    const angle = rotation + (i * 2 * Math.PI) / sides;
    return `${(64 + radius * Math.cos(angle)).toFixed(2)},${(64 + radius * Math.sin(angle)).toFixed(2)}`;
  }).join(" ");
}
const shapes = {
  circle: `<circle cx="64" cy="64" r="60"/>`,
  hexagon: `<polygon points="${polygon(6, 62, -Math.PI / 2)}"/>`,
  shield: `<path d="M64 4 L116 20 V60 C116 92 94 114 64 124 C34 114 12 92 12 60 V20 Z"/>`,
  octagon: `<polygon points="${polygon(8, 62, Math.PI / 8)}"/>`,
  diamond: `<path d="M64 2 Q68 2 71 5 L123 57 Q126 64 123 71 L71 123 Q64 128 57 123 L5 71 Q2 64 5 57 L57 5 Q60 2 64 2 Z"/>`,
};
// The emblem's square in each shape (side, and how far it sits above centre): narrower shapes hold a smaller one.
const emblemBoxes = {
  circle: [84, 0],
  hexagon: [80, 0],
  shield: [76, 4],
  octagon: [82, 0],
  diamond: [62, 0],
};
const kindShapes = {
  map: "circle",
  record: "hexagon",
  skill: "shield",
  milestone: "shield",
  special: "octagon",
};


async function iconMarkup(name) {
  const { __iconData } = await import(join(icons, `${name}.mjs`));
  return __iconData.node
    .map(([tag, attributes]) => {
      const attrs = Object.entries(attributes)
        .filter(([key]) => key !== "key")
        .map(([key, value]) => `${key}="${value}"`)
        .join(" ");
      return `<${tag} ${attrs}/>`;
    })
    .join("");
}

// The transform goes on the outline element itself: a clip path or mask can't hold a <g>.
function scaled(shape, factor, attrs) {
  const transform = `translate(64 64) scale(${factor}) translate(-64 -64)`;
  return shape.replace(/^<(\w+)/, `<$1 transform="${transform}" ${attrs}`);
}

function stops(colours) {
  return colours
    .map((c, i) => `<stop offset="${(i / (colours.length - 1)).toFixed(3)}" stop-color="${c}"/>`)
    .join("");
}

// Thin wedges from the centre, alternating light and dark: gem facets on the frame, rays in the background.
function wedges(count, light, dark) {
  return Array.from({ length: count }, (_, i) => {
    const a = (i * 2 * Math.PI) / count;
    const b = ((i + 1) * 2 * Math.PI) / count;
    const point = (angle) => `${(64 + 110 * Math.cos(angle)).toFixed(1)},${(64 + 110 * Math.sin(angle)).toFixed(1)}`;
    return `<polygon points="64,64 ${point(a)} ${point(b)}" fill="${i % 2 ? dark : light}"/>`;
  }).join("");
}

// Wedges stepping round the colour wheel, for a holographic frame.
function prism(count) {
  return Array.from({ length: count }, (_, i) => {
    const a = (i * 2 * Math.PI) / count;
    const b = ((i + 1) * 2 * Math.PI) / count;
    const point = (angle) => `${(64 + 110 * Math.cos(angle)).toFixed(1)},${(64 + 110 * Math.sin(angle)).toFixed(1)}`;
    const lightness = i % 2 ? 62 : 78;
    return `<polygon points="64,64 ${point(a)} ${point(b)}" fill="hsl(${Math.round((i * 360 * 2) / count) % 360} 95% ${lightness}%)"/>`;
  }).join("");
}

// The same scattered stars for every badge that uses them, so re-running changes nothing.
function stars() {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  return Array.from({ length: 34 }, () => {
    const r = (0.3 + random() * 0.9).toFixed(2);
    return `<circle cx="${(14 + random() * 100).toFixed(1)}" cy="${(14 + random() * 100).toFixed(1)}" r="${r}" fill="#ffffff" opacity="${(0.25 + random() * 0.6).toFixed(2)}"/>`;
  }).join("");
}

async function svg({ shape: shapeName, material, field, emblem: emblemSpec }) {
  const rim = material.rim;
  const light = rim[0];
  const mid = rim[Math.floor(rim.length / 2)];
  const emblemColour = material.emblem ?? light;
  const glow = material.glow ?? mid;
  const [fieldCentre, fieldEdge] = material.field ?? navy;
  const shape = shapes[shapeName];
  const inner = 0.8;
  const hue = material.hue ? `class="hue"` : "";

  let emblem;
  if (emblemSpec.map) {
    const picture = readFileSync(join(out, "source", `${emblemSpec.map}.jpg`)).toString("base64");
    emblem = `<g clip-path="url(#inner)">
      <image href="data:image/jpeg;base64,${picture}" x="10" y="10" width="108" height="108" preserveAspectRatio="xMidYMid slice"/>
      <rect width="128" height="128" fill="url(#vignette)"/>
    </g>`;
  } else if (emblemSpec.file || existsSync(join(out, "emblems", "small", `${emblemSpec.id}.png`))) {
    // A generated emblem (scripts/badge-emblems.py) replaces the placeholder icon; `file` picks a toned copy.
    const file = emblemSpec.file ?? join(out, "emblems", "small", `${emblemSpec.id}.png`);
    const picture = readFileSync(file).toString("base64");
    emblem = `<image href="data:image/png;base64,${picture}" x="25" y="25" width="78" height="78" filter="url(#lift)"/>`;
  } else {
    const paths = await iconMarkup(emblemSpec.icon);
    // Lucide draws on a 24 grid; 2.3× makes the emblem about 55 px of the 128.
    emblem = `<g filter="url(#glow)" transform="translate(64 64) scale(2.3) translate(-12 -12)" fill="none" stroke="${emblemColour}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${paths}</g>`;
  }

  const pattern = {
    rays: `<g clip-path="url(#inner)" opacity="0.5">${wedges(24, mid, "none")}</g><rect width="128" height="128" clip-path="url(#inner)" fill="url(#rayfade)"/>`,
    stars: `<g clip-path="url(#inner)">${stars()}</g>`,
  }[field] ?? "";

  const effects = [
    material.facets &&
      `<g mask="url(#ring)" ${hue}>${wedges(18, "#ffffff", "#000000").replaceAll('fill="#ffffff"', 'fill="#ffffff" opacity="0.32"').replaceAll('fill="#000000"', 'fill="#000000" opacity="0.18"')}</g>`,
    material.prism &&
      `<g mask="url(#ring)" ${hue} opacity="0.6">${prism(36)}</g>`,
    material.sheen &&
      `<g mask="url(#ring)"><rect x="-20" y="30" width="170" height="22" fill="#ffffff" opacity="0.22" transform="rotate(-30 64 64)"/></g>`,
    material.shine &&
      `<g clip-path="url(#outer)"><g transform="rotate(25 64 64)"><rect class="shine" x="-30" y="-40" width="30" height="210" fill="url(#shineband)"/></g></g>`,
  ]
    .filter(Boolean)
    .join("\n  ");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <style>
    .shine { animation: shine 4s ease-in-out infinite; }
    @keyframes shine { 0%, 55% { transform: translateX(-40px); } 100% { transform: translateX(200px); } }
    .hue { animation: hue 8s linear infinite; }
    @keyframes hue { to { filter: hue-rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { .shine, .hue { animation: none; } .shine { opacity: 0; } }
  </style>
  <defs>
    <linearGradient id="rim" x1="0" y1="0" x2="1" y2="1">${stops(rim)}</linearGradient>
    <linearGradient id="bevel" x1="0" y1="0" x2="1" y2="1">${stops([...rim].reverse())}</linearGradient>
    <radialGradient id="field" cx="0.5" cy="0.35" r="0.75">
      <stop offset="0" stop-color="${fieldCentre}"/><stop offset="1" stop-color="${fieldEdge}"/>
    </radialGradient>
    <radialGradient id="tint" cx="0.5" cy="0.4" r="0.6">
      <stop offset="0" stop-color="${mid}" stop-opacity="0.28"/><stop offset="1" stop-color="${mid}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="rayfade" cx="0.5" cy="0.5" r="0.55">
      <stop offset="0.2" stop-color="${fieldCentre}" stop-opacity="0.6"/><stop offset="1" stop-color="${fieldEdge}" stop-opacity="0.7"/>
    </radialGradient>
    <radialGradient id="vignette" cx="0.5" cy="0.45" r="0.6">
      <stop offset="0.55" stop-color="#0a1120" stop-opacity="0"/><stop offset="1" stop-color="#0a1120" stop-opacity="0.75"/>
    </radialGradient>
    <linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.14"/><stop offset="0.5" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="shineband" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0"/><stop offset="0.5" stop-color="#ffffff" stop-opacity="0.55"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="outer">${scaled(shape, 1, "")}</clipPath>
    <clipPath id="inner">${scaled(shape, inner, "")}</clipPath>
    <mask id="ring">${scaled(shape, 1, `fill="#ffffff"`)}${scaled(shape, inner, `fill="#000000"`)}</mask>
    <filter id="lift" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="1.5" stdDeviation="1.5" flood-color="#000000" flood-opacity="0.55"/>
    </filter>
    <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="1.2" result="blur"/>
      <feFlood flood-color="${glow}" flood-opacity="0.85"/><feComposite operator="in" in2="blur"/>
      <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <g ${hue}>
    ${scaled(shape, 1, `fill="url(#rim)"`)}
    ${scaled(shape, 0.9, `fill="url(#bevel)"`)}
  </g>
  ${scaled(shape, inner, `fill="url(#field)"`)}
  ${scaled(shape, inner, `fill="url(#tint)"`)}
  ${pattern}
  ${emblem}
  <g clip-path="url(#inner)"><rect width="128" height="64" fill="url(#gloss)"/></g>
  ${scaled(shape, inner, `fill="none" stroke="#000000" stroke-opacity="0.35" stroke-width="2"`)}
  ${effects}
  ${scaled(shape, 1, `fill="none" stroke="${light}" stroke-opacity="0.5" stroke-width="1"`)}
</svg>
`;
}

// The style study: the same four generated emblems drawn four ways, from game-like to quiet, to find the one that
// sits best on the site. Colours come from the site's tokens (web/src/ui/tokens.css).
const token = {
  bg: "#0e1622",
  surface: "#152030",
  raised: "#1b2a3e",
  overlay: "#213249",
  borderStrong: "#34496a",
  accent: "#00c8f0",
  gold: "#e8b931",
  silver: "#b8c2cc",
  bronze: "#c7834a",
};
const studyEmblems = [
  { id: "first-record", shape: "hexagon", material: "gold", colour: token.gold, tone: "gold" },
  { id: "tier-10-sideways", shape: "shield", material: "platinum", colour: token.accent, tone: "accent" },
  { id: "lego-trilogy", shape: "circle", material: "bronze", colour: token.bronze, tone: "bronze" },
  { id: "eazy-under-30", shape: "shield", material: "silver", colour: token.silver, tone: "silver" },
];

// Site style (lead, 2026-12-07): a flat face in the site's surfaces, one clean outline in the material's colour,
// a soft glow of that colour behind the emblem, and the emblem toned onto the material's colour ramp
// (`python3 scripts/badge-emblems.py tone`). Rare finishes keep the flat language: a gradient outline, a slow
// shine and, for holographic, shifting colour.
const flatMaterials = {
  bronze: { line: token.bronze, tone: "bronze" },
  silver: { line: token.silver, tone: "silver" },
  gold: { line: token.gold, tone: "gold" },
  platinum: { line: token.accent, tone: "accent" },
  emerald: { line: "#4cc38a", tone: "emerald" },
  ruby: { line: "#f06a6a", tone: "ruby" },
  sapphire: { line: "#5b8cff", tone: "sapphire" },
  amethyst: { line: "#b05de0", tone: "violet" },
  obsidian: { line: "#8b6cff", tone: "violet", face: ["#241c3d", "#0b0814"], rare: true },
  crystal: {
    line: "#9fe6ff",
    gradient: ["#ffffff", "#9fe6ff", "#e8fbff", "#5fc4e8", "#ffffff"],
    tone: "ice",
    shine: true,
    rare: true,
  },
  iridescent: {
    line: "#c8b8ff",
    gradient: ["#ffc6ea", "#ffe7a6", "#b6ffd8", "#a6e4ff", "#d4b8ff", "#ffc6ea"],
    tone: "pearl",
    shine: true,
    rare: true,
  },
  holographic: {
    line: "#b18cff",
    gradient: ["#ff7fcf", "#ffd86b", "#6bffb0", "#5fd0ff", "#a678ff", "#ff7fcf"],
    tone: "pearl",
    shine: true,
    hue: true,
    rare: true,
  },
};
// Direction A colours by kind instead of material.
const kindFlat = {
  map: flatMaterials.emerald,
  record: flatMaterials.gold,
  skill: flatMaterials.platinum,
  milestone: flatMaterials.silver,
  special: flatMaterials.obsidian,
};

async function flatBadge({ shape: shapeName, line, gradient, tone, face, shine, hue, rare, halo = true, width = 3, field, emblem: spec }) {
  const shape = shapes[shapeName];
  const [faceTop, faceEdge] = face ?? [token.overlay, token.surface];
  const outline = gradient ? "url(#outline)" : line;
  const hueClass = hue ? `class="hue"` : "";
  const toned = spec.id && tone && join(out, "emblems", "toned", tone, `${spec.id}.png`);

  let emblem = "";
  if (spec.map) {
    const picture = readFileSync(join(out, "source", `${spec.map}.jpg`)).toString("base64");
    emblem = `<g clip-path="url(#inside)">
      <image href="data:image/jpeg;base64,${picture}" x="6" y="6" width="116" height="116" preserveAspectRatio="xMidYMid slice"/>
      <rect width="128" height="128" fill="url(#vignette)"/>
    </g>`;
  } else if (toned && existsSync(toned)) {
    const picture = readFileSync(toned).toString("base64");
    const [side, lift] = emblemBoxes[shapeName];
    emblem = `<image href="data:image/png;base64,${picture}" x="${64 - side / 2}" y="${64 - side / 2 - lift}" width="${side}" height="${side}" filter="url(#lift)"/>`;
  } else {
    const paths = await iconMarkup(spec.icon);
    emblem = `<g transform="translate(64 64) scale(2.2) translate(-12 -12)" fill="none" stroke="${line}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${paths}</g>`;
  }

  const pattern = {
    rays: `<g clip-path="url(#inside)" opacity="0.09">${wedges(24, line, "none")}</g>`,
    stars: `<g clip-path="url(#inside)">${stars()}</g>`,
  }[field] ?? "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <style>
    .shine { animation: shine 4s ease-in-out infinite; }
    @keyframes shine { 0%, 55% { transform: translateX(-40px); } 100% { transform: translateX(200px); } }
    .hue { animation: hue 8s linear infinite; }
    @keyframes hue { to { filter: hue-rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { .shine, .hue { animation: none; } .shine { opacity: 0; } }
  </style>
  <defs>
    <radialGradient id="face" cx="0.5" cy="0.3" r="0.8">
      <stop offset="0" stop-color="${faceTop}"/><stop offset="1" stop-color="${faceEdge}"/>
    </radialGradient>
    <radialGradient id="halo" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${line}" stop-opacity="0.22"/><stop offset="1" stop-color="${line}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="vignette" cx="0.5" cy="0.45" r="0.6">
      <stop offset="0.55" stop-color="${token.bg}" stop-opacity="0"/><stop offset="1" stop-color="${token.bg}" stop-opacity="0.7"/>
    </radialGradient>
    ${gradient ? `<linearGradient id="outline" x1="0" y1="0" x2="1" y2="1">${stops(gradient)}</linearGradient>` : ""}
    <linearGradient id="shineband" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0"/><stop offset="0.5" stop-color="#ffffff" stop-opacity="0.35"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="inside">${scaled(shape, 0.95, "")}</clipPath>
    <filter id="lift" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="1.5" stdDeviation="1.5" flood-color="#000000" flood-opacity="0.5"/>
    </filter>
  </defs>
  ${scaled(shape, 0.95, `fill="url(#face)"`)}
  ${pattern}
  ${halo && !spec.map ? `<circle cx="64" cy="64" r="48" fill="url(#halo)" clip-path="url(#inside)"/>` : ""}
  ${emblem}
  ${shine ? `<g clip-path="url(#inside)"><g transform="rotate(25 64 64)"><rect class="shine" x="-30" y="-40" width="30" height="210" fill="url(#shineband)"/></g></g>` : ""}
  ${
    // Rare finishes get a second, inner outline in their own colours, so they read as rare even standing still.
    rare
      ? `<g ${hueClass}>${scaled(shape, 0.85, `fill="none" stroke="${outline}" stroke-opacity="0.7" stroke-width="1.5" stroke-linejoin="round"`)}</g>`
      : scaled(shape, 0.86, `fill="none" stroke="${token.borderStrong}" stroke-opacity="0.8" stroke-width="1"`)
  }
  <g ${hueClass}>${scaled(shape, 0.95, `fill="none" stroke="${outline}" stroke-width="${width}" stroke-linejoin="round"`)}</g>
</svg>
`;
}

// Every badge in every direction, in the site style.
const flatDirections = {
  shapes: (badge) => ({ shape: kindShapes[badge.kind], ...kindFlat[badge.kind] }),
  metals: (badge) => ({ shape: "hexagon", ...flatMaterials[badge.material] }),
  both: (badge) => ({ shape: kindShapes[badge.kind], ...flatMaterials[badge.material] }),
};
for (const [direction, frame] of Object.entries(flatDirections)) {
  mkdirSync(join(out, direction), { recursive: true });
  for (const badge of badges) {
    const file = join(out, direction, `${badge.id}.svg`);
    writeFileSync(file, await flatBadge({ ...frame(badge), field: badge.field, emblem: badge }));
  }
}

// The showcase: one badge in every material, then one frame over each background.
mkdirSync(join(out, "showcase"), { recursive: true });
for (const [name, material] of Object.entries(flatMaterials)) {
  const file = join(out, "showcase", `material-${name}.svg`);
  writeFileSync(file, await flatBadge({ shape: "hexagon", ...material, emblem: { id: "first-record", icon: "crown" } }));
}
const backgrounds = {
  plain: {},
  tinted: { face: ["#3a3016", token.surface] },
  rays: { field: "rays" },
  stars: { face: ["#1c2350", "#070a1e"], field: "stars" },
  violet: { face: ["#3a1f66", "#140a28"], field: "rays" },
  picture: { picture: true },
};
for (const [name, background] of Object.entries(backgrounds)) {
  const file = join(out, "showcase", `background-${name}.svg`);
  const emblem = background.picture ? { map: "bhop_arcane" } : { id: "tier-10-sideways", icon: "mountain" };
  writeFileSync(file, await flatBadge({ shape: "shield", ...flatMaterials.gold, ...background, emblem }));
}

// The style study's files.
mkdirSync(join(out, "study"), { recursive: true });
const tonedFile = (e, tone) => join(out, "emblems", "toned", tone, `${e.id}.png`);
for (const e of studyEmblems) {
  if (!existsSync(tonedFile(e, e.tone))) continue;
  const write = (style, markup) => writeFileSync(join(out, "study", `${style}-${e.id}.svg`), markup);
  // 1. As generated, in the glossy frame.
  write("game", await svg({ shape: e.shape, material: materials[e.material], emblem: { id: e.id } }));
  // 2. Glossy frame, emblem toned to the frame's material.
  write("toned", await svg({ shape: e.shape, material: materials[e.material], emblem: { file: tonedFile(e, e.tone) } }));
  // 3. Site style (the one chosen): see `flatBadge`.
  write("site", await flatBadge({ shape: e.shape, ...flatMaterials[e.material], emblem: { id: e.id } }));
  // 4. Quiet: every badge in the site's cyan and slate; shape and emblem tell them apart.
  write("quiet", await flatBadge({ shape: e.shape, line: token.borderStrong, tone: "accent", halo: false, width: 2, emblem: { id: e.id } }));
}

// The frame-set comparison (web/src/app/dev/badges/frameSets.json): the same sample badges drawn with each
// candidate set of shapes and materials, plus each shape on its own.
const frameSets = JSON.parse(readFileSync(join(root, "web/src/app/dev/badges/frameSets.json"), "utf8"));
mkdirSync(join(out, "sets"), { recursive: true });
for (const name of Object.keys(shapes)) {
  const markup = await flatBadge({ shape: name, ...flatMaterials.silver, emblem: { id: "spare-laurel", icon: "award" } });
  writeFileSync(join(out, "sets", `shape-${name}.svg`), markup);
}
for (const name of Object.keys(flatMaterials)) {
  const markup = await flatBadge({ shape: "hexagon", ...flatMaterials[name], emblem: { id: "first-record", icon: "crown" } });
  writeFileSync(join(out, "sets", `material-${name}.svg`), markup);
}
for (const set of frameSets.sets) {
  mkdirSync(join(out, "sets", set.id), { recursive: true });
  for (const badge of frameSets.badges) {
    const pick = set.picks[badge.id];
    const markup = await flatBadge({ shape: pick.shape, ...flatMaterials[pick.material], field: pick.field, emblem: badge });
    writeFileSync(join(out, "sets", set.id, `${badge.id}.svg`), markup);
  }
}

console.log(`${badges.length} badges × 3 directions, the showcase and the style study → ${out}`);
