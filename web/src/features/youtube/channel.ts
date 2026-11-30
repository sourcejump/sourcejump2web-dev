// SourceJump's YouTube uploads, read from the channel's public feed: no API key, and the feed carries titles,
// dates, view counts and descriptions. Cached for an hour; YouTube itself refreshes the feed about that often.
import { cacheLife } from "next/cache";

export const CHANNEL_ID = "UCyEAWx-xBlI-uP2RkqaG43A";
export const CHANNEL_URL = "https://www.youtube.com/@SourceJump";
const FEED_URL = `https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`;

/** One part of a video, from the `00:23 bhop_map - 33.817 - player` lines in its description. */
export interface Chapter {
  seconds: number;
  /** The timestamp as written, like `02:09`. */
  stamp: string;
  /** For a run: the map, time, runner and any style note. For anything else (Intro, Transition): just a title. */
  map?: string;
  time?: string;
  player?: string;
  note?: string;
  title: string;
}

export interface ChannelVideo {
  id: string;
  title: string;
  publishedAt: string;
  views: number;
  /** The run chapters only; intros and transitions are dropped. */
  runs: Chapter[];
}

export async function channelVideos(): Promise<ChannelVideo[]> {
  return fetchFeed().catch(() => []);
}

// Throws on failure rather than returning [], so a failed read isn't cached for the hour.
async function fetchFeed(): Promise<ChannelVideo[]> {
  "use cache";
  cacheLife("hours");
  const response = await fetch(FEED_URL);
  if (!response.ok) throw new Error(`YouTube feed: ${response.status}`);
  const xml = await response.text();
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].flatMap(
    ([, entry = ""]) => {
      const id = tag(entry, "yt:videoId");
      if (!id) return [];
      return [
        {
          id,
          title: decode(tag(entry, "title") ?? ""),
          publishedAt: tag(entry, "published") ?? "",
          views: Number(
            entry.match(/<media:statistics views="(\d+)"/)?.[1] ?? 0,
          ),
          runs: chapters(decode(tag(entry, "media:description") ?? "")).filter(
            (chapter) => chapter.map,
          ),
        },
      ];
    },
  );
}

function tag(xml: string, name: string): string | undefined {
  return xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1];
}

function decode(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export function chapters(description: string): Chapter[] {
  return description.split("\n").flatMap((line) => {
    const match = line.match(/^\s*((?:\d+:)?\d{1,2}:\d{2})\s+(.+?)\s*$/);
    if (!match) return [];
    const [, stamp = "", rest = ""] = match;
    const seconds = stamp
      .split(":")
      .map(Number)
      .reduce((total, part) => total * 60 + part, 0);
    const parts = rest.split(/\s+-\s+/);
    const [map, time, player, ...notes] = parts;
    const isRun =
      map !== undefined &&
      time !== undefined &&
      player !== undefined &&
      /^\d+(?::\d+)*\.\d+$/.test(time);
    if (!isRun) return [{ seconds, stamp, title: rest }];
    return [
      {
        seconds,
        stamp,
        map,
        time,
        player,
        note: notes.join(" · ") || undefined,
        title: `${map} in ${time} by ${player}`,
      },
    ];
  });
}
