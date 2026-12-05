"use client";

import { useState } from "react";
import { YouTubeIcon } from "@/ui/BrandIcons";

export function VideoPoster({
  href,
  priority = false,
}: {
  href: string;
  priority?: boolean;
}) {
  const id = /^https:\/\/www\.youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})$/.exec(
    href,
  )?.[1];
  const [thumbnail, setThumbnail] = useState<
    "maxresdefault" | "hqdefault" | null
  >(priority ? "maxresdefault" : "hqdefault");
  function showFallback() {
    setThumbnail(thumbnail === "maxresdefault" ? "hqdefault" : null);
  }
  return (
    <div
      aria-hidden
      className="bg-bg relative grid aspect-video h-full place-items-center overflow-hidden"
    >
      {id && thumbnail ? (
        // YouTube serves pre-sized thumbnails.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={thumbnail}
          ref={(image) => {
            // A cached error can fire before hydration attaches onError.
            if (image?.complete && image.naturalWidth === 0) showFallback();
          }}
          src={`https://i.ytimg.com/vi/${id}/${thumbnail}.jpg`}
          alt=""
          loading={priority ? "eager" : "lazy"}
          className="absolute inset-0 size-full object-cover transition-transform duration-(--duration-slow) ease-(--ease-out) motion-safe:group-hover/post:scale-102"
          onError={showFallback}
        />
      ) : (
        <YouTubeIcon className="text-text-subtle size-8" />
      )}
    </div>
  );
}
