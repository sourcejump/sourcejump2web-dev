import type { CSSProperties } from "react";
import type { Schemas } from "@/api/client";
import { MapImage } from "@/features/maps/MapImage";
import { formatTime } from "@/features/runs/time";
import { Link } from "@/ui/Link";
import { classNames } from "@/ui/classNames";

// The route is fitted into a fixed 16:9 drawing, so lines and dots keep one size whatever the map's scale.
const WIDTH = 1600;
const HEIGHT = 900;
const MARGIN = 80;
const GRID = 64;

export function ReplayPoster({
  run,
  worldRecord,
}: {
  run: Schemas["RunDetail"];
  worldRecord: boolean;
}) {
  return (
    <div className="absolute inset-0 overflow-hidden">
      {run.map_image ? (
        <>
          <MapImage
            image={run.map_image}
            size="banner"
            className="absolute inset-0 scale-105 blur-xs"
          />
          <div className="bg-bg/55 absolute inset-0" />
        </>
      ) : (
        <ReplayRoute run={run} />
      )}
      <p className="border-border-strong bg-bg/90 absolute right-2 bottom-2 left-2 flex w-fit flex-wrap items-baseline gap-x-1.5 gap-y-0.5 rounded-md border px-2.5 py-1 text-xs sm:inset-x-3 sm:bottom-3 sm:text-sm">
        <Link
          href={`/players/${run.player.steamid64}`}
          className="text-text hover:text-accent font-semibold wrap-anywhere"
        >
          {run.player.name}
        </Link>
        <span
          className={classNames(
            "font-semibold tabular-nums",
            worldRecord ? "text-gold" : "text-accent-hover",
          )}
        >
          {formatTime(run.time)}
        </span>
        <span className="text-text-muted min-w-0 wrap-anywhere">
          on{" "}
          <Link
            href={`/maps/${encodeURIComponent(run.map)}?style=${encodeURIComponent(run.style)}&track=${run.track}`}
            className="text-text/85 hover:text-accent"
          >
            {run.map}
          </Link>
        </span>
      </p>
    </div>
  );
}

function ReplayRoute({ run }: { run: Schemas["RunDetail"] }) {
  const points = fit(run.replay?.route ?? []);
  const start = points[0];
  const finish = points.at(-1);
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="absolute inset-0 size-full opacity-60"
      role="img"
      aria-label={`${run.player.name}'s route on ${run.map}, seen from above`}
    >
      <defs>
        <pattern
          id="replay-grid"
          width={GRID}
          height={GRID}
          patternUnits="userSpaceOnUse"
        >
          <path
            d={`M${GRID} 0H0V${GRID}`}
            fill="none"
            className="stroke-border"
            strokeWidth={2}
          />
        </pattern>
      </defs>
      <rect width={WIDTH} height={HEIGHT} fill="url(#replay-grid)" />
      {points.length > 1 && (
        <polyline
          points={points.map(([x, y]) => `${x},${y}`).join(" ")}
          pathLength={1}
          fill="none"
          className="stroke-accent motion-draw"
          // In screen pixels, so the line reads the same on a phone and a wide screen.
          vectorEffect="non-scaling-stroke"
          strokeWidth={3}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
      {start && (
        <circle cx={start[0]} cy={start[1]} r={14} className="fill-success" />
      )}
      {finish && points.length > 1 && (
        // Appears as the line reaches it.
        <circle
          cx={finish[0]}
          cy={finish[1]}
          r={14}
          className="fill-warning motion-enter"
          style={{ "--motion-delay": "1800ms" } as CSSProperties}
        />
      )}
    </svg>
  );
}

/** Scales the route into the drawing, centred, north up (Source's y points north; SVG's points down). */
function fit(points: number[][]): [number, number][] {
  // The API sends [x, y] pairs; its schema can only say "arrays of numbers".
  const route = points.map(([x = 0, y = 0]) => [x, y] as const);
  if (route.length === 0) return [];
  const xs = route.map(([x]) => x);
  const ys = route.map(([, y]) => y);
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
  const [minY, maxY] = [Math.min(...ys), Math.max(...ys)];
  const scale = Math.min(
    (WIDTH - 2 * MARGIN) / Math.max(maxX - minX, 1),
    (HEIGHT - 2 * MARGIN) / Math.max(maxY - minY, 1),
  );
  const left = (WIDTH - (maxX - minX) * scale) / 2;
  const top = (HEIGHT - (maxY - minY) * scale) / 2;
  return route.map(([x, y]) => [
    Math.round(left + (x - minX) * scale),
    Math.round(top + (maxY - y) * scale),
  ]);
}
