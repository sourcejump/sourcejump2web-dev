"use client";
// A map's banner: its cover, cropped to the strip staff chose. Clicking it shows all the map's pictures whole,
// in a Lightbox. Staff controls for the Manage view come in as `children`, laid over it.
import { Images } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { Schemas } from "@/api/client";
import { Lightbox } from "@/ui/Lightbox";
import { MapImage } from "./MapImage";

export function MapBanner({
  map,
  images,
  children,
  controls,
}: {
  map: string;
  /** In order; the first is the cover. */
  images: Schemas["MapImage"][];
  children: ReactNode;
  controls?: ReactNode;
}) {
  const [shown, setShown] = useState<number | null>(null);
  const cover = images[0];

  return (
    <div className="border-border-strong bg-surface relative isolate flex min-h-40 flex-col justify-end overflow-hidden rounded-xl border sm:min-h-52">
      {cover ? (
        <button
          type="button"
          onClick={() => setShown(0)}
          aria-label={
            images.length > 1
              ? `View the ${images.length} pictures of ${map}`
              : `View the picture of ${map}`
          }
          className="group absolute inset-0 cursor-zoom-in overflow-hidden rounded-xl focus-visible:-outline-offset-2"
        >
          <MapImage
            image={cover}
            size="banner"
            priority
            className="transition-transform duration-(--duration-slow) ease-(--ease-out) motion-safe:group-hover:scale-105"
          />
        </button>
      ) : null}
      {cover && (
        <>
          <div
            aria-hidden
            className="from-bg via-bg/50 to-bg/15 pointer-events-none absolute inset-0 bg-linear-to-t"
          />
          <span
            aria-hidden
            className="bg-bg/80 text-text-muted pointer-events-none absolute top-4 right-4 flex items-center gap-1.5 rounded-md px-2 py-1 text-xs tabular-nums"
          >
            <Images className="size-3.5" />
            {images.length > 1 && images.length}
          </span>
        </>
      )}
      {children}
      {controls}
      <Lightbox
        label={`Pictures of ${map}`}
        images={images.map((image) => ({
          url: image.url,
          thumbnailUrl: image.thumbnail_url,
        }))}
        index={shown}
        onIndex={setShown}
      />
    </div>
  );
}
