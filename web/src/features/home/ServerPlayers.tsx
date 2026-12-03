"use client";
// A server's head count as a button that lists who's on it. The list is asked for on each opening, since it
// changes by the minute. The endpoint doesn't exist yet (docs/plans/server-players-api.md); until it does,
// the dialog says so.
import { ChevronRight, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/ui/Avatar";
import { classNames } from "@/ui/classNames";
import { Dialog } from "@/ui/Dialog";
import { Flag } from "@/ui/Flag";
import { Link } from "@/ui/Link";

export interface ServerPlayer {
  steamid64: string;
  name: string;
  avatar_url?: string | null;
  country_code?: string | null;
  /** How long they've been on the server, in seconds. */
  connected_seconds?: number | null;
}

type Listing =
  | { state: "loading" }
  | { state: "loaded"; players: ServerPlayer[] }
  | { state: "unavailable" }
  | { state: "failed" };

export type ServerPlayersPreview = Exclude<Listing, { state: "loading" }>;

export function ServerPlayers({
  ip,
  port,
  hostname,
  players,
  maxSlots,
  preview,
  compact = false,
}: {
  ip: string;
  port: number;
  hostname: string;
  players: number;
  maxSlots: number;
  preview?: ServerPlayersPreview;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [listing, setListing] = useState<Listing>({ state: "loading" });
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function show() {
    request.current?.abort();
    setOpen(true);
    if (preview) {
      setListing(preview);
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setListing({ state: "loading" });
    try {
      const response = await fetch(
        `/v1/servers/${encodeURIComponent(ip)}/${port}/players`,
        {
          cache: "no-store",
          signal: controller.signal,
        },
      );
      if (controller.signal.aborted) return;
      if (response.status === 404 || response.status === 405) {
        setListing({ state: "unavailable" });
        return;
      }
      if (!response.ok) {
        setListing({ state: "failed" });
        return;
      }
      const body: unknown = await response.json();
      if (controller.signal.aborted) return;
      if (
        !body ||
        typeof body !== "object" ||
        !("players" in body) ||
        !Array.isArray(body.players) ||
        !body.players.every(isServerPlayer)
      ) {
        setListing({ state: "failed" });
        return;
      }
      setListing({ state: "loaded", players: body.players });
    } catch {
      if (!controller.signal.aborted) setListing({ state: "failed" });
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={show}
        aria-haspopup="dialog"
        data-tooltip="See who's playing"
        className={classNames(
          "group/players border-border-strong bg-surface/80 text-text-muted hover:border-accent/40 hover:bg-accent-soft hover:text-accent focus-visible:ring-accent pointer-events-auto flex h-6 w-fit cursor-pointer items-center rounded-full border text-xs font-semibold tabular-nums backdrop-blur-sm transition-colors duration-(--duration-fast) focus-visible:ring-2 focus-visible:outline-none",
          compact ? "gap-1 pr-1 pl-1.5" : "gap-1.5 pr-1.5 pl-2",
        )}
      >
        {!compact && (
          <span aria-hidden className="bg-success size-2 shrink-0 rounded-sm" />
        )}
        <span>
          <span className={players > 0 ? "text-success" : "text-danger"}>
            {players}
          </span>
          /{maxSlots}
        </span>
        <Users aria-hidden className="size-3.5" />
        <ChevronRight
          aria-hidden
          className={classNames(
            "-ml-0.5 transition-transform duration-(--duration-fast) motion-safe:group-hover/players:translate-x-0.5",
            compact ? "size-3" : "size-3.5",
          )}
        />
        <span className="sr-only">players, see who&apos;s playing</span>
      </button>
      <Dialog
        open={open}
        onClose={() => {
          request.current?.abort();
          setOpen(false);
        }}
        title={hostname}
      >
        <PlayerList listing={listing} />
      </Dialog>
    </>
  );
}

function isServerPlayer(value: unknown): value is ServerPlayer {
  if (!value || typeof value !== "object") return false;
  const player = value as Partial<Record<keyof ServerPlayer, unknown>>;
  return (
    typeof player.steamid64 === "string" &&
    /^\d{17}$/.test(player.steamid64) &&
    typeof player.name === "string" &&
    (player.avatar_url == null || typeof player.avatar_url === "string") &&
    (player.country_code == null || typeof player.country_code === "string") &&
    (player.connected_seconds == null ||
      (typeof player.connected_seconds === "number" &&
        Number.isFinite(player.connected_seconds) &&
        player.connected_seconds >= 0))
  );
}

function PlayerList({ listing }: { listing: Listing }) {
  if (listing.state === "loading") {
    return (
      <p className="text-text-muted py-6 text-center text-sm">
        Loading players…
      </p>
    );
  }
  if (listing.state === "unavailable") {
    return (
      <p className="text-text-muted py-6 text-center text-sm">
        Player lists aren&apos;t available for servers yet.
      </p>
    );
  }
  if (listing.state === "failed") {
    return (
      <p className="text-text-muted py-6 text-center text-sm">
        Couldn&apos;t load the players.
      </p>
    );
  }
  if (listing.players.length === 0) {
    return (
      <p className="text-text-muted py-6 text-center text-sm">
        Nobody&apos;s on right now.
      </p>
    );
  }
  return (
    <ul className="divide-border -my-2 flex flex-col divide-y">
      {listing.players.map((player) => (
        <li key={player.steamid64} className="flex items-center gap-3 py-2.5">
          <Avatar
            name={player.name}
            src={player.avatar_url ?? undefined}
            size="md"
          />
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <Link
              href={`/players/${player.steamid64}`}
              className="hover:text-accent truncate text-sm font-semibold"
            >
              {player.name}
            </Link>
            <Flag code={player.country_code} />
          </span>
          {player.connected_seconds != null && (
            <span className="text-text-subtle text-xs tabular-nums">
              {formatConnected(player.connected_seconds)}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function formatConnected(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return "just joined";
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
