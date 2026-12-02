// One upright bar per listed server, filled to its share of slots taken — a server browser's load column, shrunk to a glyph.
import { classNames } from "@/ui/classNames";

export interface ServerLoad {
  players: number;
  slots: number;
}

export function ServerMeter({
  servers,
  size = "sm",
}: {
  servers: ServerLoad[];
  size?: "sm" | "md";
}) {
  if (servers.length === 0) return null;
  return (
    <span
      aria-hidden
      className={classNames(
        "flex items-end gap-0.5",
        size === "sm" ? "h-3" : "h-4",
      )}
    >
      {servers.map((server, index) => {
        const share = server.slots > 0 ? server.players / server.slots : 0;
        return (
          <span
            key={index}
            className={classNames(
              "bg-border-strong relative h-full overflow-hidden",
              size === "sm" ? "w-1" : "w-1.5",
            )}
          >
            <span
              className="bg-accent absolute inset-x-0 bottom-0 transition-all duration-(--duration-slow)"
              style={{
                height: share > 0 ? `${Math.max(share * 100, 18)}%` : "0%",
              }}
            />
          </span>
        );
      })}
    </span>
  );
}
