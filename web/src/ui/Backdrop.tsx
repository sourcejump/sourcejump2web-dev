// A picture filling the box behind a header, placed where its owner put it, under a shade that keeps the text
// over it readable on any picture: dark behind the text on the left (all over on phones, where text spans the
// width), lighter to the right, and fading into the page at the bottom.
import type { ComponentProps } from "react";
import { classNames } from "./classNames";

/**
 * Where a picture sits in its box. The picture first covers the box (as `object-fit: cover`), then is scaled by
 * `zoom` (1–3) about the point (`x`, `y`), in percent of both the picture and the box: that point of the picture
 * stays on that point of the box. The picture always covers the box, whatever its shape, and a box of another
 * shape (a phone) shows about the same part of it.
 */
export interface Placement {
  x: number;
  y: number;
  zoom: number;
}

export const PLACEMENT_LIMITS = { minZoom: 1, maxZoom: 3 } as const;

/** Centred, not zoomed. */
export const CENTRED: Placement = { x: 50, y: 50, zoom: 1 };

export function Backdrop({
  src,
  placement,
  className,
  ...props
}: {
  src: string;
  placement: Placement;
} & Omit<ComponentProps<"div">, "children">) {
  const origin = `${placement.x}% ${placement.y}%`;
  return (
    <div
      aria-hidden
      className={classNames(
        "pointer-events-none absolute inset-0 overflow-hidden",
        className,
      )}
      {...props}
    >
      {/* Stored at the size it's shown, so there's nothing for Next's resizer to do. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        draggable={false}
        className="size-full object-cover select-none"
        style={{
          objectPosition: origin,
          transform: `scale(${placement.zoom})`,
          transformOrigin: origin,
        }}
      />
      <div className="absolute inset-0 bg-[linear-gradient(90deg,color-mix(in_srgb,var(--color-bg)_88%,transparent)_0%,color-mix(in_srgb,var(--color-bg)_62%,transparent)_45%,color-mix(in_srgb,var(--color-bg)_20%,transparent)_100%)] max-sm:bg-[color-mix(in_srgb,var(--color-bg)_70%,transparent)]" />
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-linear-to-t from-[color-mix(in_srgb,var(--color-bg)_70%,transparent)] to-transparent" />
    </div>
  );
}

/**
 * How far (in percent) to move the placement's point when the picture is dragged by `dx`, `dy` pixels in a box
 * of `width` × `height`, so the picture follows the pointer. A picture of `aspect` (width / height).
 */
export function dragPlacement(
  placement: Placement,
  dx: number,
  dy: number,
  width: number,
  height: number,
  aspect: number,
): Placement {
  // The picture's size once it covers the box, before zooming.
  const coverWidth = Math.max(width, height * aspect);
  const coverHeight = coverWidth / aspect;
  // A point of the picture sits at x·W + zoom·coverW·(u − x), so it moves by (W − zoom·coverW) per unit of x.
  const slackX = width - placement.zoom * coverWidth;
  const slackY = height - placement.zoom * coverHeight;
  const clamp = (value: number) => Math.min(100, Math.max(0, value));
  return {
    ...placement,
    x: slackX < -0.5 ? clamp(placement.x + (dx / slackX) * 100) : placement.x,
    y: slackY < -0.5 ? clamp(placement.y + (dy / slackY) * 100) : placement.y,
  };
}
