// The top ten of the ranking. Rows stretch so the panel matches the records board beside it.
import { Crown } from "lucide-react";
import { avatarSrc } from "@/features/players/avatarSrc";
import { Avatar } from "@/ui/Avatar";
import { classNames } from "@/ui/classNames";
import { Flag } from "@/ui/Flag";
import { Link } from "@/ui/Link";
import { number, type TopPlayer } from "./homeFormat";
import { Empty, Panel } from "./HomePanel";

const medals: Record<number, string> = {
  1: "bg-gold text-on-medal",
  2: "bg-silver text-on-medal",
  3: "bg-bronze text-on-medal",
};

export function HomeLadder({
  players,
  className,
}: {
  players: TopPlayer[] | undefined;
  className?: string;
}) {
  return (
    <Panel
      title="Top players"
      href="/leaderboards"
      icon={Crown}
      className={className}
    >
      {!players ? (
        <Empty>Couldn&apos;t load rankings.</Empty>
      ) : players.length === 0 ? (
        <Empty>No rankings yet.</Empty>
      ) : (
        <ol className="flex flex-1 flex-col">
          {players.slice(0, 10).map((entry) => (
            <li
              key={entry.player.steamid64}
              className="border-border flex flex-1 border-b last:border-0"
            >
              <Link
                href={`/players/${entry.player.steamid64}`}
                className="hover:bg-surface-raised/60 group flex flex-1 items-center gap-3 px-4 py-2.5 transition-colors duration-(--duration-fast)"
              >
                <span
                  className={classNames(
                    "grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums",
                    medals[entry.rank] ?? "text-text-subtle",
                  )}
                >
                  {entry.rank}
                </span>
                <Avatar
                  name={entry.player.name}
                  src={avatarSrc(entry.player)}
                  size="md"
                />
                <span className="flex min-w-0 flex-1 items-center gap-1.5">
                  <span className="group-hover:text-accent truncate text-sm font-semibold transition-colors duration-(--duration-fast)">
                    {entry.player.name}
                  </span>
                  <Flag code={entry.player.country_code} />
                </span>
                <span
                  className={classNames(
                    "text-sm font-bold tabular-nums",
                    entry.rank === 1 ? "text-accent" : "text-text-muted",
                  )}
                >
                  {number.format(entry.points)}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
