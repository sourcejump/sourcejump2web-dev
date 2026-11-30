"use client";

import { usePathname, useSearchParams } from "next/navigation";
import type { TwitchStream } from "@/features/twitch/streams";
import { Avatar } from "@/ui/Avatar";
import { compact } from "./homeFormat";

const VISIBLE_STREAMS = 3;

export function TwitchRows({
  streams,
  rail = false,
  demoStreams = [],
}: {
  streams: TwitchStream[];
  rail?: boolean;
  demoStreams?: TwitchStream[];
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const shown =
    rail && pathname === "/" && params.get("twitch") === "demo"
      ? demoStreams
      : streams;
  if (shown.length === 0) return null;

  const more = shown.slice(VISIBLE_STREAMS);
  return (
    <section
      aria-label="Live bhop on Twitch"
      className={
        rail
          ? "border-border mx-3 mt-4 border-t pt-4"
          : "border-border bg-surface lg:rail-collapsed:block rounded-xl border py-2 lg:hidden @4xl:col-span-2"
      }
    >
      <h2 className="font-display text-text-muted px-3 pb-2 text-xs font-bold">
        Live bhop on Twitch
      </h2>
      <StreamList streams={shown.slice(0, VISIBLE_STREAMS)} />
      {more.length > 0 && (
        <details>
          <summary className="text-text-muted hover:text-text cursor-pointer px-3 py-2 text-xs">
            {more.length} more {more.length === 1 ? "stream" : "streams"}
          </summary>
          <StreamList streams={more} />
        </details>
      )}
    </section>
  );
}

function StreamList({ streams }: { streams: TwitchStream[] }) {
  return (
    <ul>
      {streams.map(({ login, name, viewers, avatar }) => (
        <li key={login}>
          <a
            href={`https://www.twitch.tv/${login}`}
            className="group hover:bg-surface-raised flex min-h-11 items-center gap-2 rounded-md px-3 text-sm focus-visible:-outline-offset-2"
            aria-label={`${name} on Twitch, Counter-Strike: Source, ${viewers} ${viewers === 1 ? "viewer" : "viewers"}`}
          >
            <Avatar name={name} src={avatar} />
            <span className="min-w-0 flex-1">
              <span className="group-hover:text-accent block truncate font-semibold">
                {name}
              </span>
              <span className="text-text-muted block truncate text-xs">
                Counter-Strike: Source
              </span>
            </span>
            <span
              aria-hidden
              className="text-text-muted flex shrink-0 items-center gap-1 text-xs tabular-nums"
            >
              <span className="bg-danger size-1.5 rounded-full" />
              {compact.format(viewers)}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
