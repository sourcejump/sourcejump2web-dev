import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import type { Schemas } from "@/api/client";
import { classNames } from "@/ui/classNames";
import { accentButtonHover } from "@/ui/controlStyles";
import { Link } from "@/ui/Link";
import { connectHref } from "./serverAddressFormat";

type Server = Schemas["ListedServer"];

export function serverMapHref(server: Server) {
  return server.map_has_page
    ? `/maps/${encodeURIComponent(server.map)}`
    : undefined;
}

export function ServerCardFrame({
  server,
  className,
  children,
  connectOnBlank = false,
  eager = false,
}: {
  server: Server;
  className: string;
  children: ReactNode;
  connectOnBlank?: boolean;
  eager?: boolean;
}) {
  const mapHref = serverMapHref(server);
  return (
    <div
      className={classNames(
        "border-border bg-surface hover:border-border-strong group relative isolate overflow-hidden rounded-xl border transition-colors duration-(--duration-fast)",
        className,
      )}
    >
      {server.map_image && (
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {/* Map images are pre-sized by the file host. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={server.map_image.thumbnail_url}
            alt=""
            loading={eager ? "eager" : "lazy"}
            style={{ objectPosition: `50% ${server.map_image.focus}%` }}
            className={classNames(
              "absolute inset-0 size-full object-cover",
              server.online
                ? "transition-transform duration-(--duration-slow) ease-(--ease-out) motion-safe:group-hover:scale-105"
                : "opacity-25 grayscale",
            )}
          />
          {server.online && (
            <span className="bg-bg/25 absolute inset-0 transition-colors duration-(--duration-base) group-hover:bg-transparent" />
          )}
          <span className="from-surface/95 via-surface/60 absolute inset-0 bg-linear-to-r to-transparent" />
        </div>
      )}
      {mapHref ? (
        <Link
          href={mapHref}
          aria-hidden="true"
          tabIndex={-1}
          className="card-map-area absolute inset-0 z-0"
        />
      ) : connectOnBlank ? (
        <a
          href={connectHref(server)}
          aria-hidden="true"
          tabIndex={-1}
          className="absolute inset-0 z-0"
        />
      ) : null}
      {children}
    </div>
  );
}

export function ServerJoin({
  server,
  compact = false,
}: {
  server: Server;
  compact?: boolean;
}) {
  return (
    <a
      href={connectHref(server)}
      aria-label={`Join ${server.hostname}`}
      className={classNames(
        "bg-surface/90 border-border-strong text-text hover:border-accent-hover focus-visible:ring-accent group/join pointer-events-auto relative z-10 flex shrink-0 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold shadow-sm backdrop-blur-sm transition-colors duration-(--duration-fast) focus-visible:ring-2 focus-visible:outline-none",
        accentButtonHover,
        compact ? "h-7 w-16" : "h-8 px-3",
      )}
    >
      Join
      <ArrowRight
        aria-hidden
        className="size-3.5 transition-transform duration-(--duration-fast) motion-safe:group-hover/join:translate-x-0.5"
      />
    </a>
  );
}
