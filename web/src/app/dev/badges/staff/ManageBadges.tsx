"use client";
// The badges page's Manage view: every badge by category with its rule in words and its holders, and the
// actions on each (edit, award, retire; un-retire or delete once retired). The editor opens in the chosen
// layout: a panel beside the list or a dialog over it.
import { Pencil, Plus, UserPlus } from "lucide-react";
import { type CSSProperties, useState } from "react";
import { Badge } from "@/ui/Badge";
import { Button } from "@/ui/Button";
import { Card, Label } from "@/ui/Card";
import { classNames } from "@/ui/classNames";
import { Dialog } from "@/ui/Dialog";
import { DividedList } from "@/ui/Divided";
import { Textarea } from "@/ui/Textarea";
import { Tooltip } from "@/ui/Tooltip";
import { AwardDialog } from "./AwardDialog";
import {
  BadgeEditorDialog,
  BadgeEditorPanel,
  type Draft,
  newDraft,
} from "./BadgeEditor";
import { requirements } from "./mockRule";
import { categories, type StaffBadge } from "./mockStaff";
import { PlaceholderArt } from "./PlaceholderArt";

export type EditorLayout = "panel" | "dialog";

export function ManageBadges({
  badges,
  onBadgesChange,
  layout,
}: {
  badges: StaffBadge[];
  onBadgesChange: (badges: StaffBadge[]) => void;
  layout: EditorLayout;
}) {
  const [editing, setEditing] = useState<Draft>();
  // Re-keys the editor so opening another badge starts from its own values.
  const [editorKey, setEditorKey] = useState(0);
  const [awarding, setAwarding] = useState<StaffBadge>();
  const [retiring, setRetiring] = useState<StaffBadge>();
  const open = (draft: Draft) => {
    setEditing(draft);
    setEditorKey((k) => k + 1);
  };
  const close = () => setEditing(undefined);

  const current = badges.filter((b) => !b.retired);
  const retired = badges.filter((b) => b.retired);
  const panelOpen = layout === "panel" && editing != null;

  return (
    <div
      className={classNames(
        "grid items-start gap-6",
        panelOpen && "lg:grid-cols-5",
      )}
    >
      <Card
        className={classNames(
          "flex min-w-0 flex-col gap-5",
          panelOpen && "lg:col-span-3",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <Label>Badges</Label>
            <p className="text-text-muted text-sm">
              Retired badges stay with their holders and leave the badges page.
            </p>
          </div>
          <Button variant="primary" onClick={() => open(newDraft())}>
            <Plus aria-hidden />
            New badge
          </Button>
        </div>

        {categories.map((category) => {
          const inCategory = current.filter(
            (b) => b.categoryId === category.id,
          );
          if (inCategory.length === 0) return null;
          return (
            <div key={category.id} className="flex flex-col gap-1">
              <span className="text-text-subtle text-xs font-bold">
                {category.name}
              </span>
              <DividedList>
                {inCategory.map((badge, index) => (
                  <BadgeRow
                    key={badge.id}
                    badge={badge}
                    index={index}
                    selected={editing?.id === badge.id}
                    compact={panelOpen}
                    onEdit={() => open(badge)}
                    onAward={() => setAwarding(badge)}
                    onRetire={() => setRetiring(badge)}
                  />
                ))}
              </DividedList>
            </div>
          );
        })}

        {retired.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className="text-text-subtle text-xs font-bold">Retired</span>
            <DividedList>
              {retired.map((badge, index) => (
                <BadgeRow
                  key={badge.id}
                  badge={badge}
                  index={index}
                  selected={editing?.id === badge.id}
                  compact={panelOpen}
                  onEdit={() => open(badge)}
                  onUnretire={() =>
                    onBadgesChange(
                      badges.map((b) =>
                        b.id === badge.id ? { ...b, retired: undefined } : b,
                      ),
                    )
                  }
                  onDelete={() =>
                    onBadgesChange(badges.filter((b) => b.id !== badge.id))
                  }
                />
              ))}
            </DividedList>
          </div>
        )}
      </Card>

      {layout === "panel" && editing && (
        <div className="min-w-0 lg:col-span-2">
          <BadgeEditorPanel key={editorKey} initial={editing} onDone={close} />
        </div>
      )}
      {layout === "dialog" && (
        <BadgeEditorDialog
          key={editorKey}
          initial={editing ?? newDraft()}
          open={editing != null}
          onDone={close}
        />
      )}

      <AwardDialog badge={awarding} onClose={() => setAwarding(undefined)} />
      <RetireDialog
        badge={retiring}
        onClose={() => setRetiring(undefined)}
        onRetire={(badge) => {
          onBadgesChange(
            badges.map((b) =>
              b.id === badge.id
                ? { ...b, retired: { at: "2026-12-07", by: "nova" } }
                : b,
            ),
          );
          setRetiring(undefined);
        }}
      />
    </div>
  );
}

function BadgeRow({
  badge,
  index,
  selected,
  compact,
  onEdit,
  onAward,
  onRetire,
  onUnretire,
  onDelete,
}: {
  badge: StaffBadge;
  index: number;
  selected: boolean;
  compact: boolean;
  onEdit: () => void;
  onAward?: () => void;
  onRetire?: () => void;
  onUnretire?: () => void;
  onDelete?: () => void;
}) {
  return (
    <li
      className={classNames(
        "motion-enter flex flex-wrap items-center gap-x-4 gap-y-2 py-3 transition-colors duration-(--duration-fast)",
        selected && "bg-accent-soft",
      )}
      style={{ "--motion-delay": `${index * 30}ms` } as CSSProperties}
    >
      <PlaceholderArt
        placeholder={badge.art.placeholder}
        faded={!!badge.retired}
        className="size-10"
      />
      <div className="flex min-w-0 grow basis-48 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span
            className={classNames(
              "font-bold",
              badge.retired && "text-text-muted",
            )}
          >
            {badge.name}
          </span>
          {badge.retired && <Badge>Retired</Badge>}
        </span>
        <span className="text-text-muted truncate text-sm">
          {requirements(badge.rule)}
        </span>
      </div>
      <span className="text-text-muted text-sm whitespace-nowrap tabular-nums">
        {badge.holders.toLocaleString("en")}{" "}
        {badge.holders === 1 ? "holder" : "holders"}
      </span>
      <div className={classNames("flex gap-1", !compact && "ml-auto")}>
        <Button variant="ghost" size="sm" onClick={onEdit}>
          <Pencil aria-hidden />
          Edit
        </Button>
        {onAward && (
          <Button variant="ghost" size="sm" onClick={onAward}>
            <UserPlus aria-hidden />
            Award
          </Button>
        )}
        {onRetire && (
          <Button variant="ghost" size="sm" onClick={onRetire}>
            Retire
          </Button>
        )}
        {onUnretire && (
          <Button variant="ghost" size="sm" onClick={onUnretire}>
            Un-retire
          </Button>
        )}
        {onDelete &&
          (badge.holders === 0 ? (
            <Button variant="ghost" size="sm" onClick={onDelete}>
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
          ))}
      </div>
    </li>
  );
}

function RetireDialog({
  badge,
  onClose,
  onRetire,
}: {
  badge?: StaffBadge;
  onClose: () => void;
  onRetire: (badge: StaffBadge) => void;
}) {
  const [note, setNote] = useState("");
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
          <Button variant="primary" onClick={() => badge && onRetire(badge)}>
            Retire
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <ul className="text-text-muted flex list-disc flex-col gap-1 pl-5 text-sm">
          <li>It leaves the badges page and is no longer awarded.</li>
          <li>
            The {badge?.holders.toLocaleString("en")} players who have it keep
            it, and it stays on their profiles.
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
            maxLength={300}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
      </div>
    </Dialog>
  );
}
