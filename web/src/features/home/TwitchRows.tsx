import { compact } from "./homeFormat";

// Fictional display names with local monogram avatars. No broadcaster lookups or channel links in beta.
const channels = [
  {
    name: "Copper Kestrel",
    game: "Momentum Mod",
    viewers: 132,
    color: "bg-amber-800 text-amber-100",
  },
  {
    name: "Quiet Circuit",
    game: "CS: Source",
    viewers: 64,
    color: "bg-sky-800 text-sky-100",
  },
  {
    name: "Slate Orbit",
    game: "Trackmania",
    viewers: 31,
    color: "bg-indigo-800 text-indigo-100",
  },
  {
    name: "Mint Relay",
    game: "Momentum Mod",
    viewers: 12,
    color: "bg-emerald-800 text-emerald-100",
  },
  {
    name: "Frost Signal",
    game: "CS: Source",
    viewers: 7,
    color: "bg-rose-800 text-rose-100",
  },
];

export function TwitchRows({ rail = false }: { rail?: boolean }) {
  return (
    <section
      aria-label="Streaming now"
      className={
        rail
          ? "border-border mx-3 mt-6 border-t pt-3"
          : "border-border bg-surface lg:rail-collapsed:block rounded-xl border py-2 lg:hidden @4xl:col-span-2"
      }
    >
      <div className="flex items-center justify-between gap-2 px-3 pb-2">
        <h2 className="font-display text-sm font-bold">Streaming now</h2>
        <span className="text-text-muted text-xs">Preview</span>
      </div>
      <div
        role="region"
        aria-label="Example channels"
        tabIndex={0}
        className="max-h-36 overflow-y-auto overscroll-contain focus-visible:-outline-offset-2"
      >
        <ul>
          {channels.map(({ name, game, viewers, color }) => (
            <li
              key={name}
              className="flex h-12 items-center gap-2 px-3 text-sm"
            >
              <span
                aria-hidden
                className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold ${color}`}
              >
                {name
                  .split(" ")
                  .map((word) => word[0])
                  .join("")}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{name}</span>
                <span
                  className="text-text-muted block truncate text-xs"
                  title={game}
                >
                  {game}
                </span>
              </span>
              <span className="text-text-muted flex shrink-0 items-center gap-1 text-xs tabular-nums">
                <span aria-hidden className="bg-danger size-1.5 rounded-full" />
                {compact.format(viewers)}
                <span className="sr-only"> viewers</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
