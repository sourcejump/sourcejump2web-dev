// Badges mockup: candidate sets of frame shapes and materials, each drawn on the same sample badges at catalog
// size, in a profile row and small, so the lead can pick one (docs/plans/badges.md, open question).
// Pictures come from scripts/badge-mock-art.mjs, which reads the same frameSets.json.
import type { ReactNode } from "react";
import { Card, Label } from "@/ui/Card";
import frameSets from "./frameSets.json";

const shapeNames: Record<string, string> = {
  circle: "Circle",
  hexagon: "Hexagon",
  shield: "Shield",
  diamond: "Diamond",
  octagon: "Octagon",
};

export function FrameSets() {
  return (
    <section className="flex flex-col gap-3">
      <Label>Frame sets</Label>
      <div className="flex flex-col gap-4">
        {frameSets.sets.map((set) => (
          <FrameSet key={set.id} set={set} />
        ))}
      </div>
    </section>
  );
}

function FrameSet({ set }: { set: (typeof frameSets.sets)[number] }) {
  const picture = (id: string) => `/dev/badges/sets/${set.id}/${id}.svg`;
  return (
    <Card id={`set-${set.id}`} className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <span className="text-lg font-bold">{set.name}</span>
        <p className="text-text-muted max-w-4xl text-sm">{set.summary}</p>
      </div>

      <div className="flex flex-wrap gap-x-10 gap-y-4">
        <Row label="Shapes">
          {set.shapes.map((shape) => (
            <Swatch
              key={shape}
              src={`/dev/badges/sets/shape-${shape}.svg`}
              name={shapeNames[shape] ?? shape}
            />
          ))}
        </Row>
        <Row label="Materials">
          {set.materials.map((material) => (
            <Swatch
              key={material}
              src={`/dev/badges/sets/material-${material}.svg`}
              name={material.charAt(0).toUpperCase() + material.slice(1)}
              note={set.rare.includes(material) ? "rare" : undefined}
            />
          ))}
        </Row>
      </div>

      <Row label="On the badges page">
        {frameSets.badges.map((badge) => (
          <li key={badge.id} className="flex w-24 flex-col items-center gap-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={picture(badge.id)} alt="" className="size-20" />
            <span className="text-text-muted text-center text-xs">
              {badge.name}
            </span>
          </li>
        ))}
      </Row>

      <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
        <Row label="Profile row">
          {frameSets.badges.map((badge) => (
            <li key={badge.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={picture(badge.id)} alt="" className="size-14" />
            </li>
          ))}
        </Row>
        <Row label="Small, next to a name">
          {frameSets.badges.map((badge) => (
            <li key={badge.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={picture(badge.id)} alt="" className="size-7" />
            </li>
          ))}
        </Row>
      </div>
    </Card>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-text-subtle text-xs">{label}</span>
      <ul className="flex flex-wrap items-end gap-2">{children}</ul>
    </div>
  );
}

function Swatch({
  src,
  name,
  note,
}: {
  src: string;
  name: string;
  note?: string;
}) {
  return (
    <li className="flex w-16 flex-col items-center gap-1">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="size-12" />
      <span className="text-xs">{name}</span>
      <span className="text-warning -mt-1 h-4 text-xs">{note}</span>
    </li>
  );
}
