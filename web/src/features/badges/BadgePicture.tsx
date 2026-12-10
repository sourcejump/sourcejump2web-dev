// A badge's picture: the file the API drew (frame, material, background, emblem), with a slow shine for rare
// materials. Badges saved before pictures were drawn show a placeholder icon in a plain frame. Every page
// showing a badge goes through here.
import {
  Award,
  Flag,
  Layers,
  type LucideIcon,
  Map,
  Rocket,
  Star,
  Timer,
  Trophy,
} from "lucide-react";
import type { Schemas } from "@/api/client";
import { classNames } from "@/ui/classNames";

export type Placeholder = Schemas["Placeholder"];
type Frame = Schemas["Frame"];

export const placeholderIcons: Record<Placeholder, LucideIcon> = {
  map: Map,
  trophy: Trophy,
  timer: Timer,
  layers: Layers,
  flag: Flag,
  star: Star,
  award: Award,
  rocket: Rocket,
};

/**
 * Each frame's outline as a clip path, so the shine stays on the badge and off the transparent corners. The
 * API draws the frames at 95% of the square (`badges/art/draw.rs`); these follow it closely enough for a
 * soft band of light.
 */
const frameClips: Record<Frame, string> = {
  circle: "circle(44.5%)",
  hexagon:
    "polygon(50% 4%, 89.8% 27%, 89.8% 73%, 50% 96%, 10.2% 73%, 10.2% 27%)",
  shield:
    "polygon(50% 5.5%, 88.6% 17.3%, 88.6% 47%, 85.7% 63.4%, 77.6% 76.9%, 65.4% 87.3%, 50% 94.5%, 34.6% 87.3%, 22.4% 76.9%, 14.3% 63.4%, 11.4% 47%, 11.4% 17.3%)",
  diamond: "polygon(50% 4%, 96% 50%, 50% 96%, 4% 50%)",
};

export function BadgePicture({
  art,
  faded = false,
  className,
}: {
  art: Schemas["BadgeArt"];
  /** For a retired badge, or one the viewer doesn't have. */
  faded?: boolean;
  className?: string;
}) {
  const picture = art.picture;
  if (picture) {
    return (
      <DrawnPicture
        url={picture.url}
        frame={picture.frame}
        shine={picture.shine}
        faded={faded}
        className={className}
      />
    );
  }
  const Icon = placeholderIcons[art.placeholder ?? "star"];
  return (
    <span
      aria-hidden
      className={classNames(
        "border-accent/50 bg-surface-raised text-accent inline-flex shrink-0 items-center justify-center rounded-md border",
        faded && "opacity-40 grayscale",
        className,
      )}
    >
      <Icon className="size-1/2" />
    </span>
  );
}

/** A drawn picture from its URL, which may be a preview not yet saved. */
export function DrawnPicture({
  url,
  frame,
  shine,
  faded = false,
  className,
}: {
  url: string;
  frame: Frame;
  shine: Schemas["Shine"];
  faded?: boolean;
  className?: string;
}) {
  // Faded badges stay still: the shine is for badges someone has.
  const moving = shine !== "none" && !faded;
  return (
    <span
      aria-hidden
      className={classNames(
        "relative inline-block shrink-0",
        faded && "opacity-40 grayscale",
        className,
      )}
    >
      {/* Small fixed-size files from storage; Next's image optimizer adds nothing for them. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt=""
        draggable={false}
        className={classNames(
          "size-full select-none",
          moving && shine === "shift" && "motion-shift",
        )}
      />
      {moving && (
        <span
          className="motion-shine absolute inset-0"
          style={{ clipPath: frameClips[frame] }}
        />
      )}
    </span>
  );
}
