"use client";
// Every badge by category, with its rule in words and its holders, and what staff can do to each: edit, award,
// retire; once retired, bring back or (with no holders) delete. Retired badges sit together at the end. A search
// narrows a long list by name or rule (lead, 2026-12-09).
import { Pencil, Plus, Search, UserPlus } from "lucide-react";
import { type CSSProperties, useState } from "react";
import { api, type Schemas } from "@/api/client";
import { BadgePicture } from "@/features/badges/BadgePicture";
import { Badge } from "@/ui/Badge";
import { Button } from "@/ui/Button";
import { Card, Label } from "@/ui/Card";
import { classNames } from "@/ui/classNames";
import { Dialog } from "@/ui/Dialog";
import { DividedList } from "@/ui/Divided";
import { Input } from "@/ui/Input";
import { Textarea } from "@/ui/Textarea";
import { Tooltip } from "@/ui/Tooltip";
import { useStaffAction } from "../useStaffAction";
import { AwardDialog } from "./AwardDialog";
import { BadgeEditor } from "./BadgeEditor";

type StaffBadge = Schemas["StaffBadge"];

/** What's open: the editor (for a badge, or a new one), an award, retiring or deleting. */
type Open =
  | { kind: "edit"; badge?: StaffBadge }
  | { kind: "award" | "retire" | "delete"; badge: StaffBadge };

export function BadgeTable({
  data,
  sets,
}: {
  data: Schemas["StaffBadges"];
  sets: Schemas["MapSet"][];
}) {
  const [open, setOpen] = useState<Open>();
  // Re-keys the editor so each opening starts from that badge's saved values.
  const [opened, setOpened] = useState(0);
  const show = (next: Open) => {
    setOpen(next);
    setOpened((n) => n + 1);
  };
  const close = () => setOpen(undefined);
  const [query, setQuery] = useState("");
  const words = query.trim().toLowerCase();
  const found = data.badges.filter(
    (badge) =>
      !words ||
      badge.name.toLowerCase().includes(words) ||
      badge.requirements.toLowerCase().includes(words),
  );
  const current = found.filter((badge) => !badge.retired);
  const retired = found.filter((badge) => badge.retired);

  return (
    <Card className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Label>Badges</Label>
          <p className="text-text-muted text-sm">
            A new or changed rule only adds holders; nobody loses a badge.
            Retired badges stay with their holders and leave the badges page.
          </p>
        </div>
        <Button
          variant="primary"
          disabled={data.categories.length === 0}
          onClick={() => show({ kind: "edit" })}
        >
          <Plus aria-hidden />
          New badge
        </Button>
      </div>

      {data.badges.length > 0 && (
        <Input
          icon={Search}
          size="sm"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find a badge by name or rule"
          aria-label="Find a badge"
          className="max-w-sm"
        />
      )}
      {words && found.length === 0 && (
        <p className="text-text-muted text-sm">No badge matches.</p>
      )}
      {data.categories.length === 0 && (
        <p className="text-text-muted text-sm">
          Add a category below first; every badge is in one.
        </p>
      )}
      {data.categories.map((category) => {
        const badges = current.filter((b) => b.category_id === category.id);
        if (badges.length === 0) return null;
        return (
          <Group key={category.id} name={category.name}>
            {badges.map((badge, index) => (
              <Row key={badge.id} badge={badge} index={index}>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => show({ kind: "edit", badge })}
                >
                  <Pencil aria-hidden />
                  Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => show({ kind: "award", badge })}
                >
                  <UserPlus aria-hidden />
                  Award
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => show({ kind: "retire", badge })}
                >
                  Retire
                </Button>
              </Row>
            ))}
          </Group>
        );
      })}
      {retired.length > 0 && (
        <Group name="Retired">
          {retired.map((badge, index) => (
            <Row key={badge.id} badge={badge} index={index}>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => show({ kind: "edit", badge })}
              >
                <Pencil aria-hidden />
                Edit
              </Button>
              <Unretire badge={badge} />
              {badge.holders === 0 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => show({ kind: "delete", badge })}
                >
                  Delete
                </Button>
              ) : (
                <Tooltip content="Only a badge nobody has can be deleted.">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-disabled
                    className="opacity-50"
                  >
                    Delete
                  </Button>
                </Tooltip>
              )}
            </Row>
          ))}
        </Group>
      )}

      <BadgeEditor
        key={`edit-${opened}`}
        open={open?.kind === "edit"}
        badge={open?.kind === "edit" ? open.badge : undefined}
        data={data}
        sets={sets}
        onClose={close}
      />
      <AwardDialog
        key={`award-${opened}`}
        badge={open?.kind === "award" ? open.badge : undefined}
        onClose={close}
      />
      <RetireDialog
        key={`retire-${opened}`}
        badge={open?.kind === "retire" ? open.badge : undefined}
        onClose={close}
      />
      <DeleteDialog
        badge={open?.kind === "delete" ? open.badge : undefined}
        onClose={close}
      />
    </Card>
  );
}

function Group({
  name,
  children,
}: {
  name: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-text-subtle pt-1 text-xs font-bold">{name}</span>
      {/* Lines above and below too, so a lone row is set off like the rest. */}
      <DividedList className="border-border border-y">{children}</DividedList>
    </div>
  );
}

function Row({
  badge,
  index,
  children,
}: {
  badge: StaffBadge;
  index: number;
  children: React.ReactNode;
}) {
  return (
    <li
      className="motion-enter flex flex-wrap items-center gap-x-4 gap-y-2 py-3"
      style={{ "--motion-delay": `${index * 30}ms` } as CSSProperties}
    >
      <BadgePicture
        art={badge.art}
        faded={!!badge.retired}
        className="size-10"
      />
      <div className="flex min-w-0 grow basis-48 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2">
          <span
            className={classNames(
              "font-bold",
              badge.retired && "text-text-muted",
            )}
          >
            {badge.name}
          </span>
          {badge.retired && <Badge>Retired</Badge>}
          {badge.checking && !badge.retired && (
            <Tooltip content="Everyone is being checked against its rule; new holders appear within a few minutes.">
              <span tabIndex={0} className="rounded-sm">
                <Badge tone="accent">Checking</Badge>
              </span>
            </Tooltip>
          )}
        </span>
        <span className="text-text-muted text-sm">{badge.requirements}</span>
      </div>
      <span className="text-text-muted text-sm whitespace-nowrap tabular-nums">
        {badge.holders.toLocaleString("en")}{" "}
        {badge.holders === 1 ? "holder" : "holders"}
      </span>
      <div className="ml-auto flex gap-1">{children}</div>
    </li>
  );
}

function Unretire({ badge }: { badge: StaffBadge }) {
  const action = useStaffAction();
  return (
    <Tooltip
      content={
        action.error ??
        "Back on the badges page; players who met it meanwhile get it."
      }
    >
      <Button
        variant="ghost"
        size="sm"
        disabled={action.busy}
        onClick={() =>
          action.run(
            () =>
              api.POST("/v1/staff/badges/{id}/unretire", {
                params: { path: { id: badge.id } },
              }),
            "It couldn't be brought back. Try again.",
          )
        }
      >
        Un-retire
      </Button>
    </Tooltip>
  );
}

function RetireDialog({
  badge,
  onClose,
}: {
  badge?: StaffBadge;
  onClose: () => void;
}) {
  const [note, setNote] = useState("");
  const action = useStaffAction();
  async function retire() {
    if (!badge) return;
    const done = await action.run(
      () =>
        api.POST("/v1/staff/badges/{id}/retire", {
          params: { path: { id: badge.id } },
          body: { note: note.trim() || null },
        }),
      "It couldn't be retired. Try again.",
    );
    if (done) onClose();
  }
  return (
    <Dialog
      open={badge != null}
      onClose={onClose}
      title={`Retire ${badge?.name ?? ""}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={action.busy} onClick={retire}>
            {action.busy ? "Retiring…" : "Retire"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <ul className="text-text-muted flex list-disc flex-col gap-1 pl-5 text-sm">
          <li>It leaves the badges page and is no longer awarded.</li>
          <li>
            The {badge?.holders.toLocaleString("en")}{" "}
            {badge?.holders === 1 ? "player who has" : "players who have"} it
            keep it, and it stays on their profiles.
          </li>
          <li>You can un-retire it later; awards then pick up again.</li>
        </ul>
        <div className="flex flex-col gap-1">
          <label
            htmlFor="retire-note"
            className="text-text-muted text-xs font-bold"
          >
            Note for the staff log (optional)
          </label>
          <Textarea
            id="retire-note"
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

function DeleteDialog({
  badge,
  onClose,
}: {
  badge?: StaffBadge;
  onClose: () => void;
}) {
  const action = useStaffAction();
  async function remove() {
    if (!badge) return;
    const done = await action.run(
      () =>
        api.DELETE("/v1/staff/badges/{id}", {
          params: { path: { id: badge.id } },
        }),
      "It couldn't be deleted. Try again.",
    );
    if (done) onClose();
  }
  return (
    <Dialog
      open={badge != null}
      onClose={onClose}
      title={`Delete ${badge?.name ?? ""}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={action.busy} onClick={remove}>
            {action.busy ? "Deleting…" : "Delete"}
          </Button>
        </>
      }
    >
      <p className="text-text-muted text-sm">
        Nobody has it, so it can go for good. The staff log keeps a line about
        it.
      </p>
      {action.error && (
        <p className="text-danger mt-3 text-sm">{action.error}</p>
      )}
    </Dialog>
  );
}
