"use client";
// The latest upload, playable in place. YouTube's player only loads once someone presses play; a poster stands
// in until then.
import { Play } from "lucide-react";
import { useState } from "react";
import type { ChannelVideo } from "@/features/youtube/channel";
import { classNames } from "@/ui/classNames";

export function VideoPlayer({
  video,
  fill = false,
  className,
}: {
  video: ChannelVideo;
  fill?: boolean;
  className?: string;
}) {
  const [playing, setPlaying] = useState(false);
  // maxres isn't made for every upload; YouTube answers with a 404 placeholder, so fall back to hq.
  const [poster, setPoster] = useState("maxresdefault");
  return (
    <div
      className={classNames(
        "bg-bg relative aspect-video w-full overflow-hidden",
        fill && "@4xl:aspect-auto @4xl:min-h-0 @4xl:flex-1",
        className,
      )}
    >
      {playing ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
          title={video.title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          className="absolute inset-0 size-full"
        />
      ) : (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          className="group absolute inset-0 flex items-center justify-center"
        >
          {/* A YouTube thumbnail, already sized by YouTube. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`https://i.ytimg.com/vi/${video.id}/${poster}.jpg`}
            alt=""
            onError={() => setPoster("hqdefault")}
            className="absolute inset-0 size-full object-cover transition-transform duration-(--duration-slow) ease-(--ease-out) motion-safe:group-hover:scale-102"
          />
          <span className="bg-bg/25 absolute inset-0 transition-colors duration-(--duration-base) group-hover:bg-transparent" />
          <span className="bg-accent text-on-accent group-hover:bg-accent-hover relative grid size-14 place-items-center rounded-full shadow-lg transition duration-(--duration-fast) motion-safe:group-hover:scale-105">
            <Play aria-hidden className="ml-0.5 size-5 fill-current" />
          </span>
          <span className="sr-only">Play {video.title}</span>
        </button>
      )}
    </div>
  );
}
