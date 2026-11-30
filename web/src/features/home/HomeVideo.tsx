// The channel's newest upload, playable in place, with its title and a link out to YouTube.
import { ArrowUpRight } from "lucide-react";
import { formatSince } from "@/features/runs/time";
import { CHANNEL_URL, type ChannelVideo } from "@/features/youtube/channel";
import { YouTubeIcon } from "@/ui/BrandIcons";
import { classNames } from "@/ui/classNames";
import { compact, youtubeWatchUrl } from "./homeFormat";
import { Empty } from "./HomePanel";
import { VideoPlayer } from "./VideoPlayer";

export function HomeVideo({
  video,
  matchServers = false,
}: {
  video: ChannelVideo | undefined;
  matchServers?: boolean;
}) {
  if (!video) {
    return (
      <section
        aria-label="Latest video"
        className={classNames(
          "border-border bg-surface rounded-xl border",
          matchServers && "@4xl:h-full",
        )}
      >
        <Empty>
          The latest video couldn&apos;t be loaded.{" "}
          <a
            className="text-accent hover:text-accent-hover"
            href={CHANNEL_URL}
            target="_blank"
            rel="noreferrer"
          >
            Watch on YouTube
          </a>
        </Empty>
      </section>
    );
  }
  return (
    <section
      aria-label="Latest video"
      className={classNames(
        "border-border bg-surface flex flex-col overflow-hidden rounded-xl border",
        matchServers && "@4xl:h-full",
      )}
    >
      <VideoPlayer video={video} fill={matchServers} />
      <div className="flex items-center gap-4 px-4 py-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="font-display truncate text-sm font-bold">
            {video.title}
          </h2>
          <p className="text-text-muted text-xs tabular-nums">
            {compact.format(video.views)} views ·{" "}
            <time dateTime={video.publishedAt} suppressHydrationWarning>
              {formatSince(video.publishedAt)}
            </time>
          </p>
        </div>
        <a
          href={youtubeWatchUrl(video.id)}
          target="_blank"
          rel="noreferrer"
          className="border-border text-text-muted hover:border-border-strong hover:text-text flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors duration-(--duration-fast)"
        >
          <YouTubeIcon className="size-3.5" />
          YouTube
          <ArrowUpRight aria-hidden className="size-3" />
        </a>
      </div>
    </section>
  );
}
