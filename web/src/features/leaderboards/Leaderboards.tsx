// The Leaderboards page: in one style and kind of track, a podium of the top three by points, then the points
// ranking beside the completions ranking. Pre-2.0 switches both to the old site's records.
import { CircleCheckBig, Crown } from "lucide-react";
import { api } from "@/api/client";
import { Empty } from "@/features/home/HomePanel";
import { currentStyles } from "@/features/ruleset/styles";
import {
  type BoardParams,
  BoardChoices,
  boardApiQuery,
  boardFrom,
  boardQuery,
  completedLabel,
} from "./BoardChoices";
import { PointsNote } from "./PointsNote";
import { RankPanel } from "./RankPanel";

const numbers = new Intl.NumberFormat("en");

export async function Leaderboards({ params }: { params: BoardParams }) {
  const styles = await currentStyles();
  const choice = boardFrom(params, styles);
  const legacy = choice.legacy;
  const board = await api
    .GET("/v1/leaderboards", { params: { query: boardApiQuery(choice) } })
    .then((result) => result.data)
    .catch(() => undefined);
  const query = boardQuery(choice, styles);
  const noun = choice.track === "bonuses" ? "bonuses" : "maps";
  const description = legacy
    ? "Records from the old site, before SourceJump 2.0."
    : `${choice.style ? styles.name(choice.style) : "All styles"} · ${
        choice.track === "bonuses" ? "Bonuses" : "Main tracks"
      }${board && board.out_of > 0 ? ` · ${numbers.format(board.out_of)} ${noun}` : ""}`;

  const leaderPoints = board?.top_players[0]?.points ?? 0;
  const outOf = board?.out_of ?? 0;

  return (
    <div className="flex flex-col gap-5">
      {/* The sidebar already names the page, so the title is for screen readers only. */}
      <h1 className="sr-only">Leaderboards</h1>
      <div className="flex flex-col gap-3 @3xl:flex-row @3xl:items-center @3xl:justify-between">
        <BoardChoices board={choice} styles={styles} path="/leaderboards" />
        <p className="text-text-subtle text-xs font-medium">{description}</p>
      </div>

      {!board ? (
        <div className="border-border bg-surface rounded-xl border">
          <Empty>
            The leaderboards couldn&apos;t be loaded. Try again in a moment.
          </Empty>
        </div>
      ) : (
        // Keyed by what's shown, so every row enters on a new choice, not only the players who are new.
        <div key={query} className="flex flex-col gap-5">
          <div className="grid gap-5 @4xl:grid-cols-2">
            <RankPanel
              title="Points"
              icon={Crown}
              href={`/leaderboards/points${query}`}
              standings={board.top_players}
              empty={
                !legacy && !board.points.tiers
                  ? "Points start once maps have tiers."
                  : "Nobody has points here yet."
              }
              share={(standing) =>
                leaderPoints > 0 ? standing.points / leaderPoints : 0
              }
              value={(standing) => numbers.format(standing.points)}
              unit="points"
              className="min-w-0"
            />
            <RankPanel
              title={completedLabel(choice.track)}
              icon={CircleCheckBig}
              href={`/leaderboards/completed${query}`}
              standings={board.completed}
              empty="Nobody has finished one yet."
              share={(standing) => (outOf > 0 ? standing.completed / outOf : 0)}
              unit={outOf > 0 ? `of ${numbers.format(outOf)} ${noun}` : noun}
              podiumValue={(standing) => numbers.format(standing.completed)}
              barClassName="bg-success"
              value={(standing) => (
                <>
                  {numbers.format(standing.completed)}
                  {outOf > 0 && (
                    <span className="text-text-subtle font-normal">
                      /{numbers.format(outOf)}
                    </span>
                  )}
                </>
              )}
              className="min-w-0"
            />
          </div>
          <PointsNote formula={board.points} legacy={legacy} />
        </div>
      )}
    </div>
  );
}
