// The link out of a video post. Videos stay on YouTube; nothing is embedded (lead, 2026-10-20).
import { ExternalLink, Play } from "lucide-react";
import { buttonClasses } from "@/ui/Button";
import { classNames } from "@/ui/classNames";
import { VideoPoster } from "./VideoPoster";

export function WatchOnYouTube({
  href,
  poster = false,
}: {
  href: string;
  poster?: boolean;
}) {
  if (poster) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="group/post border-border bg-bg hover:border-border-strong focus-visible:outline-accent block overflow-hidden rounded-lg border transition-colors duration-(--duration-fast)"
      >
        <div className="relative">
          <VideoPoster key={href} href={href} priority />
          <span className="bg-accent text-on-accent group-hover/post:bg-accent-hover absolute top-1/2 left-1/2 grid size-12 -translate-1/2 place-items-center rounded-full transition-colors duration-(--duration-fast)">
            <Play aria-hidden className="ml-0.5 size-5 fill-current" />
          </span>
        </div>
        <span className="text-text border-border flex items-center justify-between gap-2 border-t px-3 py-2.5 text-sm font-semibold">
          Watch on YouTube{" "}
          <ExternalLink aria-hidden className="text-text-muted size-4" />
        </span>
      </a>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={classNames(
        buttonClasses({ variant: "secondary", size: "sm" }),
        "relative z-10",
      )}
    >
      <Play aria-hidden />
      Watch on YouTube
      <ExternalLink aria-hidden />
    </a>
  );
}
