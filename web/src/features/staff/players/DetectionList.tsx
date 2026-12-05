"use client";
import { api, type Schemas } from "@/api/client";
import { formatDateTime, formatSince } from "@/features/runs/time";
import { DividedList } from "@/ui/Divided";
import { Link } from "@/ui/Link";
import { Pager } from "@/ui/Pager";
import { Tooltip } from "@/ui/Tooltip";
import { useStaffPages } from "../useStaffPages";

type Page = Schemas["Detections"];
type Detection = Schemas["Detection"];

export function DetectionList({
  player,
  first,
}: {
  player: Schemas["PlayerRef"];
  first: Page;
}) {
  const { current, page, pageCount, more, loading, failed, go } = useStaffPages(
    first,
    (cursor) =>
      api.GET("/v1/staff/players/{player}/detections", {
        params: {
          path: { player: player.steamid64 },
          query: { before: cursor },
        },
      }),
  );
  const { detections } = current;

  if (detections.length === 0) {
    return (
      <p className="text-text-muted text-sm">
        No anti-cheat detections for this player.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <DividedList as="ul">
        {detections.map((detection) => (
          <DetectionItem
            key={detection.id}
            detection={detection}
            current={player.name}
          />
        ))}
      </DividedList>
      {failed && (
        <p className="text-danger text-sm">
          This page of detections couldn&apos;t be loaded. Try again.
        </p>
      )}
      {loading && (
        <p role="status" className="text-text-muted text-sm">
          Loading detections…
        </p>
      )}
      <Pager
        page={page}
        pageCount={pageCount}
        more={more}
        showJump={false}
        href={() => "#"}
        onPageChange={go}
      />
    </div>
  );
}

/** `current` is the player's name now; the name they had on the server is shown when it differs. */
function DetectionItem({
  detection,
  current,
}: {
  detection: Detection;
  current: string;
}) {
  return (
    <li className="flex items-baseline gap-4 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="break-words">{detection.message}</p>
        <p className="text-text-subtle text-sm">
          <Link href={`/maps/${detection.map}`} className="hover:text-accent">
            {detection.map}
          </Link>{" "}
          on {detection.server.name}
          {detection.player_name !== current && (
            <> as {detection.player_name}</>
          )}
        </p>
      </div>
      <Tooltip
        content={`Detected ${formatDateTime(detection.detected_at)} by the server's clock, received ${formatDateTime(detection.received_at)}`}
      >
        {/* Rendered on the server and again in the browser, which can be a minute later; either is right. */}
        <time
          dateTime={detection.detected_at}
          tabIndex={0}
          suppressHydrationWarning
          className="text-text-subtle rounded-sm text-sm whitespace-nowrap"
        >
          {formatSince(detection.detected_at)}
        </time>
      </Tooltip>
    </li>
  );
}
