// The busiest servers as join cards: the current map's art behind the server's name, the map (linking to its
// page), the head count (listing who's on) and a join button.
import { ServerAddress } from "@/features/servers/ServerAddress";
import { serverAddress } from "@/features/servers/serverAddressFormat";
import {
  ServerCardFrame,
  ServerJoin,
  serverMapHref,
} from "@/features/servers/ServerCardFrame";
import { VerifiedServerBadge } from "@/features/servers/VerifiedServerBadge";
import { Flag } from "@/ui/Flag";
import { Link } from "@/ui/Link";
import type { ListedServer } from "./homeFormat";
import { ServerPlayers } from "./ServerPlayers";

export function HomeServers({ servers }: { servers: ListedServer[] }) {
  return (
    <section aria-label="Servers" className="flex min-w-0 flex-1">
      <ul className="grid flex-1 auto-rows-fr gap-3">
        {servers.map((server) => (
          <li
            key={serverAddress(server)}
            className="flex min-w-0 @4xl:min-h-22"
          >
            <ServerCard server={server} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ServerCard({ server }: { server: ListedServer }) {
  const mapHref = serverMapHref(server);
  return (
    <ServerCardFrame
      server={server}
      className="flex min-h-20 min-w-0 flex-1 items-center gap-4 px-4 py-2"
      connectOnBlank
    >
      <div className="pointer-events-none relative z-10 flex min-w-0 flex-1 flex-col items-start gap-0.5">
        <span className="text-text-muted flex max-w-full items-center gap-1.5 text-xs font-medium">
          <Flag code={server.country_code} />
          <span className="truncate">{server.hostname}</span>
          {server.connected && <VerifiedServerBadge />}
        </span>
        {mapHref ? (
          <Link
            href={mapHref}
            className="font-display hover:text-accent group-has-[.card-map-area:hover]:text-accent pointer-events-auto max-w-full truncate text-base font-bold transition-colors duration-(--duration-fast)"
          >
            {server.map}
          </Link>
        ) : (
          <span className="font-display max-w-full truncate text-base font-bold">
            {server.map}
          </span>
        )}
        <div className="mt-1 flex max-w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          <ServerPlayers
            ip={server.ip}
            port={server.port}
            hostname={server.hostname}
            players={server.players}
            maxSlots={server.max_slots}
          />
          <ServerAddress address={serverAddress(server)} />
        </div>
      </div>
      <ServerJoin server={server} />
    </ServerCardFrame>
  );
}
