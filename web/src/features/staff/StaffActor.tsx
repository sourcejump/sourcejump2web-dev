import type { Schemas } from "@/api/client";
import { Link } from "@/ui/Link";

export function StaffActor({
  player,
}: {
  player: Schemas["PlayerRef"] | null | undefined;
}) {
  if (!player) return <span className="text-text-muted">Command line</span>;
  return (
    <Link
      href={`/players/${player.steamid64}`}
      className="text-danger font-bold underline-offset-4 hover:underline focus-visible:underline"
    >
      {player.name}
    </Link>
  );
}
