import { CircleX } from "lucide-react";
import type { ReactNode } from "react";
import type { Schemas } from "@/api/client";
import {
  ServerPlayers,
  type ServerPlayersPreview,
} from "@/features/home/ServerPlayers";
import { formatAgo } from "@/features/runs/time";
import { classNames } from "@/ui/classNames";
import { Flag } from "@/ui/Flag";
import { Link } from "@/ui/Link";
import { ServerAddress } from "./ServerAddress";
import { ServerCardFrame, ServerJoin, serverMapHref } from "./ServerCardFrame";
import { serverAddress } from "./serverAddressFormat";
import { VerifiedServerBadge } from "./VerifiedServerBadge";

type Server = Schemas["ListedServer"];

export function ServerRow({
  server,
  unlisted = false,
  badges,
  tools,
  eager = false,
  previewPlayers,
}: {
  server: Server;
  unlisted?: boolean;
  badges?: ReactNode;
  tools?: ReactNode;
  eager?: boolean;
  previewPlayers?: ServerPlayersPreview;
}) {
  const mapHref = serverMapHref(server);
  const mapClass = "font-display min-w-0 wrap-anywhere text-base font-bold";
  const offlineTone = !server.online && "text-text-muted grayscale";
  return (
    <ServerCardFrame
      server={server}
      eager={eager}
      className={classNames(
        "flex h-full min-w-0 flex-col",
        unlisted && "border-dashed",
      )}
    >
      <div
        className={classNames(
          "pointer-events-none relative z-10 flex min-w-0 flex-1 flex-col gap-1.5 px-3 py-2.5",
          server.online ? "bg-surface/25" : "bg-surface/50",
        )}
      >
        <div className="flex items-start justify-between gap-2 text-xs leading-5">
          <h3
            className={classNames(
              "text-text-muted flex min-w-0 items-center gap-1.5 font-medium",
              offlineTone,
            )}
          >
            {server.country_code && <Flag code={server.country_code} />}
            <span className="flex min-w-0 items-center gap-1">
              <span className="min-w-0 wrap-anywhere">{server.hostname}</span>
              {server.connected && <VerifiedServerBadge />}
            </span>
          </h3>
          <span
            className={classNames(
              "flex shrink-0 items-center gap-1.5 font-semibold",
              server.online
                ? "text-text text-shadow-surface w-16 justify-center text-shadow-sm"
                : "text-danger",
            )}
          >
            {server.online ? (
              <span aria-hidden className="bg-success size-1.5 rounded-full" />
            ) : (
              <CircleX aria-hidden className="size-3.5" />
            )}
            {server.online ? "Online" : "Offline"}
          </span>
        </div>
        <div
          className={classNames(
            "flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1",
            offlineTone,
          )}
        >
          {mapHref ? (
            <Link
              href={mapHref}
              className={classNames(
                mapClass,
                "hover:text-accent group-has-[.card-map-area:hover]:text-accent pointer-events-auto transition-colors duration-(--duration-fast)",
              )}
            >
              {server.map}
            </Link>
          ) : (
            <span className={mapClass}>{server.map}</span>
          )}
          {badges}
        </div>
        <div
          className={classNames(
            "mt-auto flex items-center justify-between gap-2",
            offlineTone,
          )}
        >
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            {server.online ? (
              <ServerPlayers
                ip={server.ip}
                port={server.port}
                hostname={server.hostname}
                players={server.players}
                maxSlots={server.max_slots}
                preview={previewPlayers}
                compact
              />
            ) : (
              <span className="text-text-muted block text-xs">
                Last seen{" "}
                <time dateTime={server.last_seen_at}>
                  {formatAgo(server.seen_minutes_ago)}
                </time>
              </span>
            )}
            <ServerAddress address={serverAddress(server)} />
          </div>
          {server.online && <ServerJoin server={server} compact />}
        </div>
      </div>
      {tools && (
        <div className="border-border bg-surface relative z-10 flex flex-wrap justify-end gap-2 border-t p-2">
          {tools}
        </div>
      )}
    </ServerCardFrame>
  );
}

export function ServerRowFrame({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <div
      className={classNames(
        "border-border bg-surface overflow-hidden rounded-xl border",
        className,
      )}
    >
      {children}
    </div>
  );
}
