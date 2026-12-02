// One map in the Maps page's grid: its picture with the tier and name laid over it, the player and bonus counts in the
// corner, then the main track's top three times and the signed-in player's own, each linking to its run. The picture
// opens the map in the style those times are in.
import { Flag as FlagIcon, Users } from "lucide-react";
import type { Schemas } from "@/api/client";
import { formatTime } from "@/features/runs/time";
import { classNames } from "@/ui/classNames";
import { Link } from "@/ui/Link";
import { Medal } from "@/ui/Medal";
import { TierBadge } from "@/ui/TierBadge";
import { MapImage } from "./MapImage";

/** Every row is the same height, so tiles line up whether a map has one time or three. */
const ROW = "flex h-8 items-center gap-2.5 rounded-md px-2";
const TOP = 3;

export function MapTile({
  map,
  href,
  tierCount,
  signInHref,
}: {
  map: Schemas["MapSummary"];
  /** The map's page, on the style the tile's times are in. */
  href: string;
  tierCount: number | null | undefined;
  /** Set when nobody is signed in: the "Your time" row offers sign-in instead. */
  signInHref?: string;
}) {
  const top = (map.top ?? []).slice(0, TOP);
  const mine = map.viewer_time;
  // The tile isn't one link: its time rows link to runs, and a link can't hold other links.
  return (
    <article className="group border-border bg-surface hover:border-border-strong flex h-full flex-col overflow-hidden rounded-xl border transition-colors duration-(--duration-base)">
      <Link
        href={href}
        className="relative block overflow-hidden"
        aria-label={
          map.tier != null ? `${map.name}, tier ${map.tier}` : map.name
        }
      >
        <MapImage
          image={map.image}
          size="card"
          className="rounded-none border-0 transition-transform duration-(--duration-slow) ease-out motion-safe:group-hover:scale-105"
        />
        {/* Fades the picture into the tile, so the name reads on any picture. */}
        <span
          aria-hidden
          className="from-surface via-surface/40 absolute inset-0 bg-linear-to-t to-transparent"
        />
        <span className="absolute top-2 right-2 flex gap-1">
          {map.bonuses > 0 && (
            <span className="bg-bg/75 text-text-muted flex h-5 items-center gap-1 rounded-md px-1.5 text-xs font-semibold backdrop-blur-sm">
              <FlagIcon aria-hidden className="size-3" />
              <span className="tabular-nums">{map.bonuses}</span>
              <span className="sr-only">
                {map.bonuses === 1 ? "bonus" : "bonuses"}
              </span>
            </span>
          )}
          <span className="bg-bg/75 text-text-muted flex h-5 items-center gap-1 rounded-md px-1.5 text-xs font-semibold backdrop-blur-sm">
            <Users aria-hidden className="size-3" />
            <span className="tabular-nums">{map.players}</span>
            <span className="sr-only">
              {map.players === 1 ? "player" : "players"}
            </span>
          </span>
        </span>
        <span className="absolute inset-x-0 bottom-0 flex items-center gap-2 px-3 pb-2">
          {map.tier != null && tierCount != null && (
            <span className="bg-surface flex rounded-md">
              <TierBadge tier={map.tier} tierCount={tierCount} />
            </span>
          )}
          <span className="font-display group-hover:text-accent min-w-0 truncate text-base font-bold transition-colors duration-(--duration-fast)">
            {map.name}
          </span>
        </span>
      </Link>

      <div className="flex flex-1 flex-col gap-1 px-1.5 pt-1 pb-1.5">
        <ol className="flex flex-col text-sm" aria-label="Fastest times">
          {top.map((entry, index) => {
            const isMe = entry.player.steamid64 === mine?.player.steamid64;
            return (
              <li key={entry.run_id}>
                <Link
                  href={`/runs/${entry.run_id}`}
                  className={classNames(
                    ROW,
                    "hover:bg-surface-raised transition-colors duration-(--duration-fast)",
                  )}
                >
                  <Medal placement={entry.place} />
                  <span
                    className={classNames(
                      "min-w-0 flex-1 truncate",
                      isMe ? "text-accent font-semibold" : "text-text-muted",
                    )}
                  >
                    {isMe ? "You" : entry.player.name}
                  </span>
                  <span
                    className={classNames(
                      "font-bold tabular-nums",
                      index === 0 ? "text-gold" : "text-text",
                    )}
                  >
                    {formatTime(entry.time)}
                  </span>
                </Link>
              </li>
            );
          })}
          {/* Empty places keep every tile the same height. */}
          {Array.from({ length: TOP - top.length }, (_, index) => (
            <li
              key={`empty-${index}`}
              aria-hidden={top.length > 0 || index > 0}
              className={classNames(ROW, "text-text-subtle")}
            >
              <span className="border-border inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-dashed text-xs">
                {top.length + index + 1}
              </span>
              <span className="flex-1">
                {top.length === 0 && index === 0
                  ? "No times in this style yet"
                  : "Open"}
              </span>
            </li>
          ))}
        </ol>
        <div className="border-border mx-2 mt-auto border-t" />
        <YourTime mine={mine} signInHref={signInHref} />
      </div>
    </article>
  );
}

/** The signed-in player's own best and place, or why there isn't one. */
function YourTime({
  mine,
  signInHref,
}: {
  mine: Schemas["PlacedTime"] | null | undefined;
  signInHref?: string;
}) {
  if (mine) {
    return (
      <Link
        href={`/runs/${mine.run_id}`}
        className={classNames(
          ROW,
          "bg-accent-soft hover:bg-accent-soft/80 text-sm transition-colors duration-(--duration-fast)",
        )}
      >
        <span className="text-accent w-6 shrink-0 text-center text-xs font-bold tabular-nums">
          #{mine.place}
        </span>
        <span className="text-text flex-1 font-semibold">Your time</span>
        <span className="text-accent font-bold tabular-nums">
          {formatTime(mine.time)}
        </span>
      </Link>
    );
  }
  return (
    <div className={classNames(ROW, "text-text-subtle text-sm")}>
      <span className="w-6 shrink-0 text-center">–</span>
      <span className="flex-1">Your time</span>
      {signInHref ? (
        // A full page load: the API sends the player on to Steam.
        <a
          href={signInHref}
          className="text-text-muted hover:text-accent font-semibold"
        >
          Sign in
        </a>
      ) : (
        <span>Not finished</span>
      )}
    </div>
  );
}
