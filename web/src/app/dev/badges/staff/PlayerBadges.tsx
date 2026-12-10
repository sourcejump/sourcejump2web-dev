"use client";
// A player's Manage view, Badges section: the badges they have and how each came, removing one with a note,
// and awarding one with a note.
import { useState } from "react";
import { Button } from "@/ui/Button";
import { Card, Label } from "@/ui/Card";
import { Dialog } from "@/ui/Dialog";
import { DividedList } from "@/ui/Divided";
import { Select } from "@/ui/Select";
import { Textarea } from "@/ui/Textarea";
import { type StaffBadge, staffBadges } from "./mockStaff";
import { PlaceholderArt } from "./PlaceholderArt";

interface Held {
  badgeId: number;
  how: string;
  /** Earned by a run, rather than awarded by hand. */
  byRun: boolean;
}

const initialHeld: Held[] = [
  {
    badgeId: 1,
    how: "Earned 21 Nov 2026, by a run on bhop_lego3",
    byRun: true,
  },
  { badgeId: 5, how: "Earned 9 Nov 2026, by a run on bhop_lego2", byRun: true },
  {
    badgeId: 9,
    how: "Awarded 28 Nov 2026 by nova: “Played during the public test.”",
    byRun: false,
  },
];

export function PlayerBadges({ player }: { player: string }) {
  const [held, setHeld] = useState(initialHeld);
  const [removing, setRemoving] = useState<Held>();
  const awardable = staffBadges.filter(
    (b) => !b.retired && !held.some((h) => h.badgeId === b.id),
  );
  const [choice, setChoice] = useState(awardable[0]?.id ?? 0);
  const [note, setNote] = useState("");
  const badge = (id: number) => staffBadges.find((b) => b.id === id)!;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Label>Badges</Label>
        <p className="text-text-muted text-sm">
          What {player} has and how it came. Awards and removals go in the staff
          log with their note.
        </p>
      </div>
      <DividedList>
        {held.map((h) => {
          const b = badge(h.badgeId);
          return (
            <li
              key={h.badgeId}
              className="motion-enter flex items-center gap-4 py-3"
            >
              <PlaceholderArt
                placeholder={b.art.placeholder}
                className="size-10"
              />
              <div className="flex min-w-0 grow flex-col gap-0.5">
                <span className="font-bold">
                  {b.name}
                  {b.retired && (
                    <span className="text-text-subtle text-sm font-normal">
                      {" "}
                      · retired
                    </span>
                  )}
                </span>
                <span className="text-text-muted text-sm">{h.how}</span>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setRemoving(h)}>
                Remove
              </Button>
            </li>
          );
        })}
      </DividedList>

      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setHeld([
            ...held,
            {
              badgeId: choice,
              how: `Awarded just now by nova: “${note.trim()}”`,
              byRun: false,
            },
          ]);
          setNote("");
          setChoice(awardable.find((b) => b.id !== choice)?.id ?? 0);
        }}
      >
        <span className="text-text-muted text-xs font-bold">Award a badge</span>
        <div className="flex flex-wrap gap-2">
          <Select
            aria-label="Badge"
            value={choice}
            onChange={(event) => setChoice(Number(event.target.value))}
            className="w-56"
          >
            {awardable.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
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
          <Button type="submit" disabled={!note.trim() || !choice}>
            Award
          </Button>
        </div>
      </form>

      <RemoveDialog
        held={removing}
        badge={removing && badge(removing.badgeId)}
        player={player}
        onClose={() => setRemoving(undefined)}
        onRemove={() => {
          setHeld(held.filter((h) => h !== removing));
          setRemoving(undefined);
        }}
      />
    </Card>
  );
}

function RemoveDialog({
  held,
  badge,
  player,
  onClose,
  onRemove,
}: {
  held?: Held;
  badge?: StaffBadge;
  player: string;
  onClose: () => void;
  onRemove: () => void;
}) {
  const [note, setNote] = useState("");
  return (
    <Dialog
      open={held != null}
      onClose={onClose}
      title={`Remove ${badge?.name ?? ""} from ${player}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!note.trim()} onClick={onRemove}>
            Remove
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-text-muted text-sm">
          {held?.byRun
            ? `${player} earned it by playing. Once removed, it isn't awarded to them again by a run or the nightly check; awarding it by hand gives it back.`
            : `It was awarded by hand. Awarding it again gives it back.`}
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
            maxLength={300}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
      </div>
    </Dialog>
  );
}
