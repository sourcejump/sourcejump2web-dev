// Inside the badge dialog: the picture, what it's for and how many have it; how it was earned (by the player
// whose profile it was opened from, else by the viewer); its requirements with the viewer's own progress and
// runs on each map; and who earned it lately (lead, 2026-12-08).
import { Check } from "lucide-react";
import type { Schemas } from "@/api/client";
import { RunLink } from "@/features/runs/RunLink";
import { formatDate, formatTime } from "@/features/runs/time";
import { Avatar } from "@/ui/Avatar";
import { Label } from "@/ui/Card";
import { DividedList, DividedSection } from "@/ui/Divided";
import { Link } from "@/ui/Link";
import { ProgressBar } from "@/ui/ProgressBar";
import { BadgePicture } from "./BadgePicture";
import { holdersLine } from "./holders";

/** Checklists longer than this show as a compact grid the dialog scrolls within. */
const SHORT_LIST = 6;

export function BadgeDetails({ badge }: { badge: Schemas["BadgeDetail"] }) {
  const viewer = badge.viewer;
  const holder = badge.holder;
  const shownEarning = holder?.earned ?? viewer?.earned ?? undefined;
  const showProgress = viewer && !viewer.earned && viewer.total > 1;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-5">
        <BadgePicture
          art={badge.art}
          faded={!shownEarning}
          className="motion-enter size-28"
        />
        <div className="flex min-w-0 flex-col gap-1.5">
          <p>{badge.description}</p>
          <p className="text-text-muted text-sm tabular-nums">
            {badge.category} · {holdersLine(badge.holders, badge.players)}
          </p>
          {badge.retired && (
            <p className="text-text-subtle text-sm">
              Retired: it can no longer be earned.
            </p>
          )}
        </div>
      </div>

      {shownEarning && (
        <Earning earning={shownEarning} who={holder?.player.name} />
      )}

      <section className="flex flex-col gap-3">
        <Label>Requirements</Label>
        <p>{badge.requirements}</p>
        {showProgress && (
          <div className="flex items-center gap-3">
            <span className="text-text-muted text-sm">
              {holder ? "You" : "Progress"}
            </span>
            <ProgressBar
              done={viewer.done}
              total={viewer.total}
              label="Your progress"
              className="grow"
            />
            <span className="text-text-muted text-sm tabular-nums">
              {viewer.done} / {viewer.total}
            </span>
          </div>
        )}
        {holder && viewer?.earned && (
          <p className="text-success text-sm">You have it too.</p>
        )}
        {badge.checklist.length > 0 && (
          <Checklist items={badge.checklist} signedIn={!!viewer} />
        )}
        {viewer?.best_total != null && !viewer.earned && (
          <p className="text-text-muted text-sm">
            Your best total:{" "}
            <span className="text-text tabular-nums">
              {formatTime(viewer.best_total)}
            </span>
          </p>
        )}
      </section>

      {badge.recent.length > 0 && (
        <DividedSection className="flex flex-col gap-3">
          <Label>Earned lately</Label>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {badge.recent.map(({ player, earned_at }) => (
              <li key={player.steamid64} className="flex items-center gap-2">
                <Avatar
                  name={player.name}
                  src={player.avatar_url ?? undefined}
                  size="sm"
                />
                <Link
                  href={`/players/${player.steamid64}`}
                  className="hover:text-accent"
                >
                  {player.name}
                </Link>
                <span className="text-text-subtle text-xs">
                  {formatDate(earned_at)}
                </span>
              </li>
            ))}
          </ul>
        </DividedSection>
      )}
    </div>
  );
}

/** How it was earned, set off in a soft panel: the run that met the rule, a map they made, or the staff award. */
function Earning({
  earning,
  who,
}: {
  earning: Schemas["Earning"];
  /** The profile's player; the viewer when absent. */
  who?: string;
}) {
  const run = earning.run;
  return (
    <div className="bg-surface-raised motion-enter rounded-md px-4 py-3 text-sm">
      {run ? (
        <p className="text-text-muted">
          {who ?? "You"} earned it {formatDate(earning.earned_at)} with{" "}
          <RunLink
            runId={run.id}
            className="text-text hover:text-accent tabular-nums"
          >
            {run.map} · {run.style} · {formatTime(run.time)}
          </RunLink>
        </p>
      ) : !earning.awarded_by ? (
        // Earned without a run: a map they made.
        <p className="text-text-muted">
          {who ?? "You"} earned it {formatDate(earning.earned_at)}
        </p>
      ) : (
        <p className="text-text-muted">
          Awarded to {who ?? "you"} {formatDate(earning.earned_at)}
          {earning.awarded_by && (
            <>
              {" "}
              by <span className="text-text">{earning.awarded_by.name}</span>
            </>
          )}
          {earning.note && `: ${earning.note}`}
        </p>
      )}
    </div>
  );
}

/** Each map (or style) the rule names, with the viewer's run on it; a long one as a compact grid. */
function Checklist({
  items,
  signedIn,
}: {
  items: Schemas["ChecklistItem"][];
  signedIn: boolean;
}) {
  if (items.length <= SHORT_LIST) {
    return (
      // Last in its section, the list cancels the dialog's gap-5, so the next section's line sits where a row
      // divider would and reads as the list's own bottom rule, not a gap under the last map.
      <DividedList className="border-border border-t text-sm last:-mb-5">
        {items.map((item) => (
          <li key={item.label} className="flex items-center gap-3 py-2">
            <Link href={`/maps/${item.map}`} className="hover:text-accent grow">
              {item.label}
            </Link>
            {item.finish ? (
              <RunLink
                runId={item.finish.run_id}
                className="text-text-muted hover:text-text flex items-center gap-2 tabular-nums"
              >
                {item.label === item.map && item.finish.style}
                <span className="text-text">
                  {formatTime(item.finish.time)}
                </span>
                <Check className="text-success size-4" aria-label="Done" />
              </RunLink>
            ) : (
              signedIn && <span className="text-text-subtle">Not yet</span>
            )}
          </li>
        ))}
      </DividedList>
    );
  }
  // Still to do first: those are what the viewer came for.
  const sorted = [...items].sort(
    (a, b) => Number(!!a.finish) - Number(!!b.finish),
  );
  return (
    <ul className="border-border grid max-h-64 grid-cols-1 gap-x-4 gap-y-1 overflow-y-auto rounded-md border p-3 text-sm sm:grid-cols-2">
      {sorted.map((item) => (
        <li key={item.label} className="flex min-w-0 items-center gap-2">
          {item.finish ? (
            <Check
              className="text-success size-3.5 shrink-0"
              aria-label="Done"
            />
          ) : (
            <span
              aria-hidden
              className="bg-border-strong mx-1 size-1.5 shrink-0 rounded-full"
            />
          )}
          <Link
            href={`/maps/${item.map}`}
            className={
              item.finish
                ? "text-text-muted hover:text-accent truncate"
                : "hover:text-accent truncate"
            }
          >
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
