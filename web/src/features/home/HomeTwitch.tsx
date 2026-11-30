// Live Twitch channels between the homepage's video and record tables.
import { Eye } from "lucide-react";
import {
  demoStreams,
  liveBhopStreams,
  type TwitchStream,
} from "@/features/twitch/streams";
import { compact } from "./homeFormat";

const VISIBLE_STREAMS = 3;

export async function HomeTwitch({ demo = false }: { demo?: boolean }) {
  const streams = demo ? demoStreams : await liveBhopStreams();
  if (streams.length === 0) return null;

  const more = streams.slice(VISIBLE_STREAMS);

  return (
    <section
      aria-labelledby="home-twitch"
      className="border-border bg-surface rounded-xl border @4xl:col-span-2"
    >
      <div className="flex flex-col @4xl:flex-row @4xl:items-stretch">
        <h2
          id="home-twitch"
          className="font-display border-border flex min-h-11 shrink-0 items-center gap-2 border-b px-4 text-sm font-bold @4xl:border-r @4xl:border-b-0"
        >
          <span aria-hidden className="bg-danger size-2 rounded-full" />
          Live bhop on Twitch
        </h2>
        <StreamList streams={streams.slice(0, VISIBLE_STREAMS)} />
      </div>
      {more.length > 0 && (
        <details className="border-border border-t">
          <summary className="text-text-muted hover:text-text min-h-11 cursor-pointer px-4 py-3 text-sm focus-visible:-outline-offset-2">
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
    <ul className="divide-border grid min-w-0 flex-1 divide-y @4xl:flex @4xl:flex-wrap @4xl:gap-y-px @4xl:divide-y-0">
      {streams.map(({ login, name, viewers }) => (
        <li key={login} className="min-w-0 @4xl:basis-1/3">
          <a
            href={`https://www.twitch.tv/${login}`}
            className="group hover:bg-surface-raised flex min-h-11 items-center justify-between gap-3 px-4 text-sm focus-visible:-outline-offset-2"
            aria-label={`${name} on Twitch, ${viewers} ${viewers === 1 ? "viewer" : "viewers"}`}
          >
            <span className="group-hover:text-accent min-w-0 truncate font-semibold">
              {name}
            </span>
            <span
              aria-hidden
              className="text-text-muted flex shrink-0 items-center gap-1.5 tabular-nums"
            >
              <Eye className="size-3.5" />
              {compact.format(viewers)}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
