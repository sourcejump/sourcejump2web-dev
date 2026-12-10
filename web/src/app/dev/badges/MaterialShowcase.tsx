// Badges mockup: the frame materials and backgrounds a badge can pick from, each on the same emblem so only the
// finish changes. Shown big and at profile size, since a finish has to read at both.
import { Card, Label } from "@/ui/Card";

const materials = [
  { file: "bronze", name: "Bronze" },
  { file: "silver", name: "Silver" },
  { file: "gold", name: "Gold" },
  { file: "platinum", name: "Platinum" },
  { file: "emerald", name: "Emerald" },
  { file: "ruby", name: "Ruby" },
  { file: "sapphire", name: "Sapphire" },
  { file: "obsidian", name: "Obsidian" },
  { file: "crystal", name: "Crystal", note: "shine" },
  { file: "iridescent", name: "Iridescent", note: "shine" },
  { file: "holographic", name: "Holographic", note: "shine, shifting colour" },
];

const backgrounds = [
  { file: "plain", name: "Plain" },
  { file: "tinted", name: "Tinted" },
  { file: "rays", name: "Rays" },
  { file: "stars", name: "Stars" },
  { file: "violet", name: "Custom colour" },
  { file: "picture", name: "Map picture" },
];

export function MaterialShowcase() {
  return (
    <section className="flex flex-col gap-3">
      <Label>Materials and backgrounds</Label>
      <Card className="flex flex-col gap-6">
        <p className="text-text-muted max-w-3xl text-sm">
          Any frame shape takes any material, and any background. Most badges
          would use the plain metals, so the rare finishes keep meaning
          something. Shine and shifting colour move slowly and stop for players
          who turn motion off.
        </p>
        <Swatches folder="material" items={materials} />
        <Swatches folder="background" items={backgrounds} />
      </Card>
    </section>
  );
}

function Swatches({
  folder,
  items,
}: {
  folder: string;
  items: { file: string; name: string; note?: string }[];
}) {
  return (
    <ul className="grid grid-cols-3 gap-x-4 gap-y-5 sm:grid-cols-4 lg:grid-cols-6">
      {items.map((item) => {
        const src = `/dev/badges/showcase/${folder}-${item.file}.svg`;
        return (
          <li key={item.file} className="flex flex-col items-center gap-2">
            <div className="flex items-end gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="size-20" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="size-8" />
            </div>
            <span className="text-sm">{item.name}</span>
            {item.note && (
              <span className="text-text-subtle -mt-2 text-xs">
                {item.note}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
