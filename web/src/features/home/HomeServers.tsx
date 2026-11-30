// The busiest servers as join cards: the current map's art behind the server's name, the map (linking to its
// page), the head count (listing who's on) and a join button.
import { ArrowRight } from "lucide-react";
import { Flag } from "@/ui/Flag";
import { Link } from "@/ui/Link";
import { byActivity, connectHref, type ListedServer } from "./homeFormat";
import { ServerPlayers } from "./ServerPlayers";

export function HomeServers({ servers }: { servers: ListedServer[] }) {
  return (
    // No header: three cards stacked to the video's height, so both line up with the panels below.
    <section aria-label="Servers" className="flex min-w-0 flex-1">
      <ul className="grid flex-1 auto-rows-fr gap-3">
        {byActivity(servers)
          .slice(0, 3)
          .map((server) => (
            <li key={`${server.ip}:${server.port}`} className="flex">
              <ServerCard server={server} />
            </li>
          ))}
      </ul>
    </section>
  );
}

function ServerCard({ server }: { server: ListedServer }) {
  return (
    <div className="border-border bg-surface hover:border-border-strong group relative flex min-h-20 flex-1 items-center gap-4 overflow-hidden rounded-xl border px-4 py-3 transition-colors duration-(--duration-fast)">
      {server.map_image && (
        // Map images are pre-sized by the file host.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={server.map_image.thumbnail_url}
          alt=""
          loading="lazy"
          style={{ objectPosition: `50% ${server.map_image.focus}%` }}
          className="absolute inset-0 size-full object-cover opacity-90 transition duration-(--duration-slow) ease-(--ease-out) group-hover:opacity-100 motion-safe:group-hover:scale-105"
        />
      )}
      <span
        aria-hidden
        className="from-surface/95 via-surface/60 absolute inset-0 bg-linear-to-r to-transparent"
      />
      <div className="relative flex min-w-0 flex-1 flex-col items-start gap-0.5">
        <span className="text-text-muted flex max-w-full items-center gap-1.5 text-xs font-medium">
          <Flag code={server.country_code} />
          <span className="truncate">{server.hostname}</span>
        </span>
        {server.map_has_page ? (
          <Link
            href={`/maps/${encodeURIComponent(server.map)}`}
            className="font-display hover:text-accent max-w-full truncate text-base font-bold transition-colors duration-(--duration-fast)"
          >
            {server.map}
          </Link>
        ) : (
          <span className="font-display max-w-full truncate text-base font-bold">
            {server.map}
          </span>
        )}
        <ServerPlayers
          ip={server.ip}
          port={server.port}
          hostname={server.hostname}
          players={server.players}
          maxSlots={server.max_slots}
          online={server.online}
        />
      </div>
      <a
        href={connectHref(server)}
        aria-label={`Join ${server.hostname}`}
        className="bg-surface/90 border-border-strong text-text hover:bg-accent hover:border-accent hover:text-on-accent focus-visible:ring-accent group/join relative flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold shadow-sm backdrop-blur-sm transition-colors duration-(--duration-fast) focus-visible:ring-2 focus-visible:outline-none"
      >
        Join
        <ArrowRight
          aria-hidden
          className="size-3.5 transition-transform duration-(--duration-fast) motion-safe:group-hover/join:translate-x-0.5"
        />
      </a>
    </div>
  );
}
