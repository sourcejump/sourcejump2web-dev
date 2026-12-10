// Badges mockup: the same four generated emblems drawn four ways, from game-like to quiet, to choose how badges
// sit on the site. Pictures come from scripts/badge-mock-art.mjs; toning from scripts/badge-emblems.py.
import { Card, Label } from "@/ui/Card";

const styles = [
  {
    file: "game",
    name: "1 · As generated",
    detail: "The model's own colours in the glossy frame. The most game-like.",
  },
  {
    file: "toned",
    name: "2 · Toned to the frame",
    detail:
      "The same pictures recoloured onto the frame's material, so each badge is one colour family.",
  },
  {
    file: "site",
    name: "3 · Site style (chosen)",
    detail:
      "A flat frame in the site's own surfaces: one clean outline in the badge's colour, a soft glow behind a toned emblem. No bevel or gloss.",
  },
  {
    file: "quiet",
    name: "4 · Quiet",
    detail:
      "Every badge in the site's cyan and slate. Only the shape and the emblem tell them apart; rare finishes would carry all the colour.",
  },
];

const emblems = [
  "first-record",
  "tier-10-sideways",
  "lego-trilogy",
  "eazy-under-30",
];

export function StyleStudy() {
  return (
    <section className="flex flex-col gap-3">
      <Label>Style</Label>
      <p className="text-text-muted max-w-3xl text-sm">
        The emblems are generated once; recolouring them to the site&apos;s
        palette is free and done by the script, so any of these works with the
        same pictures. Shown at dialog size and at profile size.
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        {styles.map((style) => (
          <Card key={style.file} className="flex flex-col gap-4">
            <span className="font-bold">{style.name}</span>
            <div className="flex flex-wrap items-end gap-3">
              {emblems.map((id) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={id}
                  src={`/dev/badges/study/${style.file}-${id}.svg`}
                  alt=""
                  className="size-20"
                />
              ))}
              <span className="flex gap-2 sm:ml-4">
                {emblems.map((id) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={id}
                    src={`/dev/badges/study/${style.file}-${id}.svg`}
                    alt=""
                    className="size-10"
                  />
                ))}
              </span>
            </div>
            <p className="text-text-muted text-sm">{style.detail}</p>
          </Card>
        ))}
      </div>
    </section>
  );
}
