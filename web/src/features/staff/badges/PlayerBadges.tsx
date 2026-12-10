"use client";
// A player's Manage view, Badges section: what they have and how each came, taking one away with a note, and
// awarding one with a note. A badge taken away isn't awarded to them again unless staff award it.
import { useState } from "react";
import { api, type Schemas } from "@/api/client";
import { BadgePicture } from "@/features/badges/BadgePicture";
import { RunLink } from "@/features/runs/RunLink";
import { formatDateTime } from "@/features/runs/time";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { DividedList } from "@/ui/Divided";
import { Select } from "@/ui/Select";
import { Textarea } from "@/ui/Textarea";
import { useStaffAction } from "../useStaffAction";

type Held = Schemas["HeldBadge"];

export function PlayerBadges({
  player,
  held,
  badges,
}: {
  player: Schemas["PlayerRef"];
  held: Held[];
  /** Every badge, for the award list; retired and held ones are left out of it. */
  badges: Schemas["StaffBadge"][];
}) {
  const awardable = badges.filter(
    (badge) => !badge.retired && !held.some((h) => h.id === badge.id),
  );
  const [choice, setChoice] = useState(awardable[0]?.id ?? 0);
  const [note, setNote] = useState("");
  const [removing, setRemoving] = useState<Held>();
  const action = useStaffAction();
  const chosen = awardable.some((badge) => badge.id === choice)
    ? choice
    : (awardable[0]?.id ?? 0);

  async function award() {
    const done = await action.run(
      () =>
        api.POST("/v1/staff/badges/{id}/awards", {
          params: { path: { id: chosen } },
          body: { players: [player.steamid64], note },
        }),
      "The badge couldn't be awarded. Try again.",
    );
    if (done) setNote("");
  }

  return (
    <div className="flex flex-col gap-4">
      {held.length === 0 ? (
        <p className="text-text-muted text-sm">No badges yet.</p>
      ) : (
        <DividedList>
          {held.map((badge) => (
            <li
              key={badge.id}
              className="motion-enter flex items-center gap-4 py-3"
            >
              <BadgePicture
                art={badge.art}
                faded={badge.retired}
                className="size-10"
              />
              <div className="flex min-w-0 grow flex-col gap-0.5">
                <span className="font-bold">
                  {badge.name}
                  {badge.retired && (
                    <span className="text-text-subtle text-sm font-normal">
                      {" "}
                      · retired
                    </span>
                  )}
                </span>
                <span className="text-text-muted text-sm">
                  <HowItCame badge={badge} />
                </span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setRemoving(badge)}
              >
                Remove
              </Button>
            </li>
          ))}
        </DividedList>
      )}

      {awardable.length > 0 && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void award();
          }}
        >
          <span className="text-text-muted text-xs font-bold">
            Award a badge
          </span>
          <div className="flex flex-wrap items-start gap-2">
            <Select
              aria-label="Badge"
              value={chosen}
              onChange={(event) => setChoice(Number(event.target.value))}
              className="w-56"
            >
              {awardable.map((badge) => (
                <option key={badge.id} value={badge.id}>
                  {badge.name}
                </option>
              ))}
            </Select>
            <Textarea
              aria-label="Note"
              size="sm"
              maxLength={300}
              placeholder="Note (required): why they get it"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className="min-h-10 grow basis-64"
            />
            <Button type="submit" disabled={!note.trim() || action.busy}>
              Award
            </Button>
          </div>
          {action.error && (
            <p className="text-danger text-sm">{action.error}</p>
          )}
        </form>
      )}

      <RemoveDialog
        key={removing?.id}
        badge={removing}
        player={player}
        onClose={() => setRemoving(undefined)}
      />
    </div>
  );
}

function HowItCame({ badge }: { badge: Held }) {
  const when = formatDateTime(badge.earned_at);
  if (badge.run) {
    return (
      <>
        Earned {when}, by{" "}
        <RunLink runId={badge.run.id} className="hover:text-accent">
          a run on {badge.run.map}
        </RunLink>
      </>
    );
  }
  return (
    <>
      Awarded {when}
      {badge.awarded_by && ` by ${badge.awarded_by.name}`}
      {badge.note && <>: &ldquo;{badge.note}&rdquo;</>}
    </>
  );
}

function RemoveDialog({
  badge,
  player,
  onClose,
}: {
  badge?: Held;
  player: Schemas["PlayerRef"];
  onClose: () => void;
}) {
  const [note, setNote] = useState("");
  const action = useStaffAction();
  async function remove() {
    if (!badge) return;
    const done = await action.run(
      () =>
        api.POST("/v1/staff/players/{player}/badges/{id}/remove", {
          params: { path: { player: player.steamid64, id: badge.id } },
          body: { note },
        }),
      "The badge couldn't be removed. Try again.",
    );
    if (done) onClose();
  }
  return (
    <Dialog
      open={badge != null}
      onClose={onClose}
      title={`Remove ${badge?.name ?? ""} from ${player.name}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!note.trim() || action.busy}
            onClick={remove}
          >
            {action.busy ? "Removing…" : "Remove"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-text-muted text-sm">
          {badge?.run
            ? `${player.name} earned it by playing. Once removed, it isn't awarded to them again by a run or the nightly check; awarding it by hand gives it back.`
            : "It was awarded by hand. Awarding it again gives it back."}
        </p>
        <div className="flex flex-col gap-1">
          <label
            htmlFor="remove-note"
            className="text-text-muted text-xs font-bold"
          >
            Note (required)
          </label>
          <Textarea
            id="remove-note"
            data-autofocus
            size="sm"
            maxLength={500}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
        {action.error && <p className="text-danger text-sm">{action.error}</p>}
      </div>
    </Dialog>
  );
}
