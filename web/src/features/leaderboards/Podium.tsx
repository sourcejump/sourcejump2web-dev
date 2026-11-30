// A ranking's top three as a podium at the head of its panel: first in the middle and raised, second and third
// either side, each tinted in its medal's colour. It stays three across at every width, shrinking on a phone.
import type { CSSProperties, ReactNode } from "react";
import type { Schemas } from "@/api/client";
import { avatarSrc } from "@/features/players/avatarSrc";
import { Avatar } from "@/ui/Avatar";
import { classNames } from "@/ui/classNames";
import { Flag } from "@/ui/Flag";
import { Link } from "@/ui/Link";

type Standing = Schemas["Standing"];

const places = [
  {
    glow: "from-gold/20",
    ring: "ring-gold",
    pill: "bg-gold",
    text: "text-gold",
    order: "order-2",
    label: "1st",
  },
  {
    glow: "from-silver/12",
    ring: "ring-silver",
    pill: "bg-silver",
    text: "text-silver",
    order: "order-1",
    label: "2nd",
  },
  {
    glow: "from-bronze/12",
    ring: "ring-bronze",
    pill: "bg-bronze",
    text: "text-bronze",
    order: "order-3",
    label: "3rd",
  },
];

export function Podium({
  standings,
  value,
  unit,
}: {
  standings: Standing[];
  value: (standing: Standing) => ReactNode;
  unit: string;
}) {
  return (
    <ol
      aria-label="Top three"
      className="border-border grid grid-cols-3 items-end gap-2 border-b p-3 @md:gap-3 @md:p-4"
    >
      {standings.map((standing, index) => {
        // By position, not rank: tied players share a rank but still need three distinct places.
        const place = places[index]!;
        const first = index === 0;
        return (
          <li
            key={standing.player.steamid64}
            className={classNames("motion-enter flex min-w-0", place.order)}
            style={{ "--motion-delay": `${index * 40}ms` } as CSSProperties}
          >
            <Link
              href={`/players/${standing.player.steamid64}`}
              className={classNames(
                "border-border bg-surface-raised/40 hover:border-border-strong group relative flex min-w-0 flex-1 flex-col items-center gap-3 overflow-hidden rounded-lg border px-2 text-center transition-colors duration-(--duration-fast)",
                first
                  ? "pt-6 pb-5 @md:pt-8 @md:pb-6"
                  : "pt-4 pb-4 @md:pt-5 @md:pb-5",
              )}
            >
              <span
                aria-hidden
                className={classNames(
                  "pointer-events-none absolute inset-x-0 top-0 h-24 bg-linear-to-b to-transparent",
                  place.glow,
                )}
              />
              <span className="relative">
                <Avatar
                  name={standing.player.name}
                  src={avatarSrc(standing.player)}
                  size="lg"
                  className={classNames(
                    "ring-offset-surface ring-2 ring-offset-2",
                    place.ring,
                    first ? "@md:size-16" : "@md:size-14",
                  )}
                />
                <span
                  className={classNames(
                    "text-on-medal font-display text-2xs absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full px-1.5 py-px font-bold",
                    place.pill,
                  )}
                >
                  {place.label}
                </span>
              </span>
              <span className="relative mt-1 flex max-w-full min-w-0 items-center justify-center gap-1.5">
                <span className="group-hover:text-accent font-display truncate text-sm font-bold transition-colors duration-(--duration-fast)">
                  {standing.player.name}
                </span>
                <Flag code={standing.player.country_code} />
              </span>
              <span className="relative flex max-w-full flex-col items-center gap-0.5">
                <span
                  className={classNames(
                    // Big enough to lead, small enough that a six-figure pre-2.0 total fits a third of a panel.
                    "font-display max-w-full truncate leading-none font-bold tabular-nums",
                    first
                      ? "text-xl @md:text-2xl @2xl:text-3xl"
                      : "text-lg @md:text-xl @2xl:text-2xl",
                    place.text,
                  )}
                >
                  {value(standing)}
                </span>
                <span className="text-text-subtle text-2xs font-semibold tracking-widest uppercase">
                  {unit}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
