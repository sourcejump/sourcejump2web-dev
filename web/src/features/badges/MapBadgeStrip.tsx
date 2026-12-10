"use client";
// A map's badges as one short row above its boards, so nobody misses them without the page becoming about
// badges (lead, 2026-12-09): the first few, each opening its dialog, then "+N more" to the map's Badges view.
import type { CSSProperties } from "react";
import type { Schemas } from "@/api/client";
import { Label } from "@/ui/Card";
import { Link } from "@/ui/Link";
import { BadgeLink } from "./BadgeLink";
import { BadgePicture } from "./BadgePicture";
import { StandingLine } from "./StandingLine";

/** As many as fit one row beside the link on a laptop. */
const SHOWN = 4;

export function MapBadgeStrip({
  map,
  found,
}: {
  map: string;
  found: Schemas["MapBadges"];
}) {
  const { badges } = found;
  if (badges.length === 0) return null;
  const more = badges.length - SHOWN;
  return (
    <section className="flex flex-col gap-3">
      <Label>Badges on this map</Label>
      <ul className="flex flex-wrap gap-2">
        {badges.slice(0, SHOWN).map((badge, index) => (
          <li
            key={badge.id}
            className="motion-enter min-w-0"
            style={{ "--motion-delay": `${index * 40}ms` } as CSSProperties}
          >
            <BadgeLink
              id={badge.id}
              className="border-border bg-surface hover:border-border-strong focus-visible:outline-accent motion-lift flex items-center gap-3 rounded-md border py-1.5 pr-4 pl-1.5 focus-visible:outline-2"
            >
              <BadgePicture
                art={badge.art}
                faded={badge.viewer ? !badge.viewer.earned_at : false}
                className="size-10"
              />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate text-sm font-bold">{badge.name}</span>
                {badge.viewer && (
                  <StandingLine standing={badge.viewer} barClassName="w-12" />
                )}
              </span>
            </BadgeLink>
          </li>
        ))}
        {more > 0 && (
          <li>
            <Link
              href={`/maps/${map}/badges`}
              className="border-border text-text-muted hover:border-border-strong hover:text-text flex h-full items-center rounded-md border border-dashed px-4 text-sm tabular-nums"
            >
              +{more} more
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}
