import { connection } from "next/server";
import { liveBhopStreams } from "@/features/twitch/streams";
import { Avatar } from "@/ui/Avatar";
import { compact } from "./homeFormat";

// Fictional display names with local monogram avatars. No broadcaster lookups or channel links in beta.
const examples = [
  {
    name: "Streamer1",
    game: "Momentum Mod",
    viewers: 132,
    color: "bg-tier-3",
  },
  {
    name: "Streamer2",
    game: "CS: Source",
    viewers: 64,
    color: "bg-accent",
  },
  {
    name: "Streamer3",
    game: "Momentum Mod",
    viewers: 31,
    color: "bg-tier-2",
  },
  {
    name: "Streamer4",
    game: "Momentum Mod",
    viewers: 12,
    color: "bg-tier-1",
  },
  {
    name: "Streamer5",
    game: "CS: Source",
    viewers: 7,
    color: "bg-tier-4",
  },
];

export async function TwitchRows({ rail = false }: { rail?: boolean }) {
  const beta = "https://beta.sourcejump.net";
  const preview =
    process.env.NODE_ENV === "development" ||
    [process.env.SJ_SITE_URL, process.env.SJ_API_URL].some(
      (url) => url?.replace(/\/+$/, "") === beta,
    );
  if (!preview) await connection();
  const channels = preview ? examples : await liveBhopStreams();
  if (channels.length === 0) return null;

  return (
    <section
      aria-label="Streaming now"
      className={
        rail
          ? "border-border mx-3 mt-6 border-t pt-3"
          : "border-border bg-surface rounded-xl border py-2 lg:hidden"
      }
    >
      <div className="flex items-center justify-between gap-2 px-3 pb-2">
        <h2 className="font-display text-sm font-bold">Streaming now</h2>
        {preview && <span className="text-text-muted text-xs">Preview</span>}
      </div>
      <div
        role="region"
        aria-label={preview ? "Example channels" : "Live channels"}
        tabIndex={0}
        className="stream-channel-scroll max-h-36 overflow-y-auto overscroll-contain focus-visible:-outline-offset-2"
      >
        <ul>
          {channels.map((channel) => {
            const { name, viewers } = channel;
            return (
              <li
                key={"login" in channel ? channel.login : name}
                className="flex h-12 items-center gap-2 px-3 text-sm"
              >
                {"color" in channel ? (
                  <span
                    aria-hidden
                    className={`text-bg grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold ${channel.color}`}
                  >
                    {name.replace("Streamer", "S")}
                  </span>
                ) : (
                  <Avatar name={name} src={channel.avatar} />
                )}
                <span className="min-w-0 flex-1">
                  {"login" in channel ? (
                    <a
                      href={`https://www.twitch.tv/${channel.login}`}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-accent block truncate font-semibold"
                    >
                      {name}
                    </a>
                  ) : (
                    <span className="block truncate font-semibold">{name}</span>
                  )}
                  <span className="text-text-muted block truncate text-xs">
                    {"game" in channel
                      ? channel.game
                      : "Counter-Strike: Source"}
                  </span>
                </span>
                <span className="text-text-muted flex shrink-0 items-center gap-1 text-xs tabular-nums">
                  <span
                    aria-hidden
                    className="bg-danger size-1.5 rounded-full"
                  />
                  {compact.format(viewers)}
                  <span className="sr-only"> viewers</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
