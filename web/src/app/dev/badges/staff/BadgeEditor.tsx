"use client";
// The badge editor: name, description, category, placeholder picture and rule, with a live preview of how the
// badge reads and how many players would qualify now. Two layouts for the lead to choose from: a panel beside
// the list, or a dialog over it.
import { Users } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { Button } from "@/ui/Button";
import { Card, Label } from "@/ui/Card";
import { classNames } from "@/ui/classNames";
import { CountUp } from "@/ui/CountUp";
import { Dialog } from "@/ui/Dialog";
import { DividedSection } from "@/ui/Divided";
import { Input } from "@/ui/Input";
import { Select } from "@/ui/Select";
import { Textarea } from "@/ui/Textarea";
import {
  activePlayers,
  check,
  qualifyingCount,
  requirements,
} from "./mockRule";
import {
  categories,
  type Placeholder,
  placeholders,
  type StaffBadge,
} from "./mockStaff";
import { PlaceholderArt, placeholderIcons } from "./PlaceholderArt";
import { RuleEditor, sentence } from "./RuleEditor";

export type Draft = Omit<StaffBadge, "id" | "holders"> &
  Partial<Pick<StaffBadge, "id" | "holders">>;

export const newDraft = (): Draft => ({
  name: "",
  description: "",
  categoryId: categories[0]?.id ?? 0,
  art: { placeholder: "star" },
  rule: { kind: "manual" },
});

function useDraft(initial: Draft) {
  const [draft, setDraft] = useState(initial);
  const reason = !draft.name.trim()
    ? "Give it a name."
    : !draft.description.trim()
      ? "Give it a description."
      : null;
  // A rule's refusal shows under the part it is about and in the preview, so the footer only says it's there.
  const blocked = reason ?? (check(draft.rule) ? "" : null);
  return { draft, setDraft, reason: blocked };
}

/** Layout A: a panel beside the badge list, the preview at its top so it stays in view while the rule grows. */
export function BadgeEditorPanel({
  initial,
  onDone,
}: {
  initial: Draft;
  onDone: () => void;
}) {
  const { draft, setDraft, reason } = useDraft(initial);
  return (
    <Card className="motion-enter flex flex-col gap-5 lg:sticky lg:top-20">
      <div className="flex items-center justify-between gap-3">
        <Label>{initial.id ? "Edit badge" : "New badge"}</Label>
        <Button variant="ghost" size="sm" onClick={onDone}>
          Close
        </Button>
      </div>
      <Preview draft={draft} />
      <DividedSection className="flex flex-col gap-4 pt-5">
        <Fields draft={draft} onChange={setDraft} />
      </DividedSection>
      <Actions reason={reason} isNew={!initial.id} onDone={onDone} />
    </Card>
  );
}

/** Layout B: a wide dialog over the list, the form on the left and the preview on the right. */
export function BadgeEditorDialog({
  initial,
  open,
  onDone,
}: {
  initial: Draft;
  open: boolean;
  onDone: () => void;
}) {
  const { draft, setDraft, reason } = useDraft(initial);
  return (
    <Dialog
      open={open}
      onClose={onDone}
      size="lg"
      title={initial.id ? `Edit ${initial.name}` : "New badge"}
      footer={<Actions reason={reason} isNew={!initial.id} onDone={onDone} />}
    >
      <div className="grid gap-6 md:grid-cols-5">
        <div className="flex flex-col gap-4 md:col-span-3">
          <Fields draft={draft} onChange={setDraft} />
        </div>
        <div className="md:col-span-2">
          <div className="md:sticky md:top-0">
            <Preview draft={draft} />
          </div>
        </div>
      </div>
    </Dialog>
  );
}

function Fields({
  draft,
  onChange,
}: {
  draft: Draft;
  onChange: (draft: Draft) => void;
}) {
  return (
    <>
      <Field label="Name" hint={`${draft.name.length} / 40`}>
        {(id) => (
          <Input
            id={id}
            data-autofocus
            maxLength={40}
            value={draft.name}
            placeholder="Lego trilogy"
            onChange={(event) =>
              onChange({ ...draft, name: event.target.value })
            }
          />
        )}
      </Field>
      <Field label="Description" hint={`${draft.description.length} / 200`}>
        {(id) => (
          <Textarea
            id={id}
            size="sm"
            maxLength={200}
            value={draft.description}
            placeholder="What it's for, in a sentence. The requirements are written out under it."
            onChange={(event) =>
              onChange({ ...draft, description: event.target.value })
            }
          />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Category">
          {(id) => (
            <Select
              id={id}
              value={draft.categoryId}
              onChange={(event) =>
                onChange({ ...draft, categoryId: Number(event.target.value) })
              }
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <PictureField
          value={draft.art.placeholder}
          onChange={(placeholder) =>
            onChange({ ...draft, art: { placeholder } })
          }
        />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-text-muted text-xs font-bold">Rule</span>
        <RuleEditor
          rule={draft.rule}
          onChange={(rule) => onChange({ ...draft, rule })}
        />
      </div>
    </>
  );
}

/** Until the art script draws real pictures, a badge shows one of a few icons. */
function PictureField({
  value,
  onChange,
}: {
  value: Placeholder;
  onChange: (value: Placeholder) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-text-muted text-xs font-bold">
        Picture (placeholder)
      </span>
      <div
        role="radiogroup"
        aria-label="Picture"
        className="flex flex-wrap gap-1"
      >
        {placeholders.map((name) => {
          const Icon = placeholderIcons[name];
          return (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={value === name}
              aria-label={name}
              onClick={() => onChange(name)}
              className={classNames(
                "focus-visible:outline-accent flex size-9 items-center justify-center rounded-md border transition-colors duration-(--duration-fast) focus-visible:outline-2",
                value === name
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-border text-text-muted hover:border-border-strong",
              )}
            >
              <Icon aria-hidden className="size-4" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-text-muted text-xs font-bold">
          {label}
        </label>
        {hint && (
          <span className="text-text-subtle text-xs tabular-nums">{hint}</span>
        )}
      </div>
      {children(id)}
    </div>
  );
}

/** The badge as players will read it, and who it would go to if saved now. */
function Preview({ draft }: { draft: Draft }) {
  const error = check(draft.rule);
  const count = qualifyingCount(draft.rule);
  const share = (count / activePlayers) * 100;
  return (
    <div className="flex flex-col gap-4">
      <Label>Preview</Label>
      <div className="border-border bg-bg flex items-center gap-4 rounded-md border p-4">
        <PlaceholderArt
          placeholder={draft.art.placeholder}
          className="size-14"
        />
        <div className="flex min-w-0 flex-col gap-1">
          <span className="font-bold">{draft.name || "Name"}</span>
          <p className="text-text-muted text-sm">
            {draft.description || "Description"}
          </p>
        </div>
      </div>
      {error ? (
        // A refused rule shows only why, never a sentence for a rule that can't be saved.
        <p className="text-danger motion-enter text-sm" role="status">
          {sentence(error)}
        </p>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <span className="text-text-muted text-xs font-bold">
              Requirements
            </span>
            <p key={requirements(draft.rule)} className="motion-enter text-sm">
              {requirements(draft.rule)}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-text-muted text-xs font-bold">
              Would qualify now
            </span>
            {draft.rule.kind === "manual" ? (
              <p className="text-text-muted text-sm">
                Nobody: staff award it by hand.
              </p>
            ) : (
              <p className="flex items-center gap-2 text-sm">
                <Users aria-hidden className="text-text-subtle size-4" />
                <span className="text-lg font-bold tabular-nums">
                  <CountUp value={count} />
                </span>
                <span className="text-text-muted">
                  players (
                  {share < 1 ? "under 1" : share.toFixed(share < 10 ? 1 : 0)}%
                  of players with a 2.0 run)
                </span>
              </p>
            )}
            {draft.id != null && (
              <p className="text-text-subtle text-xs">
                {draft.holders?.toLocaleString("en")} have it now. A new rule
                only adds holders; nobody loses the badge.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Actions({
  reason,
  isNew,
  onDone,
}: {
  reason: string | null;
  isNew: boolean;
  onDone: () => void;
}) {
  return (
    <div className="flex grow flex-wrap items-center justify-end gap-3">
      {reason != null && reason !== "" && (
        <span className="text-text-muted mr-auto text-sm">{reason}</span>
      )}
      <Button variant="ghost" onClick={onDone}>
        Cancel
      </Button>
      <Button variant="primary" disabled={reason != null} onClick={onDone}>
        {isNew ? "Create badge" : "Save"}
      </Button>
    </div>
  );
}
