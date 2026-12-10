"use client";
// Creating or editing a badge, in a wide dialog: the form on the left (name, description, category, picture,
// rule) and a live preview on the right. The preview asks the API, so its picture is the one it will draw,
// its text is the requirements players will read and its count is who meets the rule now; a refused rule
// shows only the API's reason.
import { Users } from "lucide-react";
import { type ReactNode, useEffect, useId, useState } from "react";
import { api, failureMessage, type Schemas } from "@/api/client";
import { BadgePicture, DrawnPicture } from "@/features/badges/BadgePicture";
import { Button } from "@/ui/Button";
import { classNames } from "@/ui/classNames";
import { CountUp } from "@/ui/CountUp";
import { Dialog } from "@/ui/Dialog";
import { Input } from "@/ui/Input";
import { Label } from "@/ui/Card";
import { Select } from "@/ui/Select";
import { Textarea } from "@/ui/Textarea";
import { useStaffAction } from "../useStaffAction";
import {
  type ArtOptions,
  type PictureDraft,
  PicturePicker,
  useArtOptions,
  usePicturePreview,
} from "./PicturePicker";
import { type Rule, RuleEditor } from "./RuleEditor";

/** As the API's limits (`staff/badges.rs`). */
const MAX_NAME = 40;
const MAX_DESCRIPTION = 200;
/** How long editing must pause before the preview is asked for. */
const PAUSE_MS = 400;

type Draft = Omit<Schemas["BadgeRequest"], "art">;

/** Where a new picture starts: the most common frame and material, on the plain background. */
const NEW_PICTURE: PictureDraft = {
  frame: "hexagon",
  material: "gold",
  background: "plain",
};

export function BadgeEditor({
  open,
  badge,
  data,
  sets,
  onClose,
}: {
  open: boolean;
  /** The badge to edit; none for a new one. */
  badge?: Schemas["StaffBadge"];
  data: Schemas["StaffBadges"];
  sets: Schemas["MapSet"][];
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(() =>
    badge
      ? {
          name: badge.name,
          description: badge.description,
          category_id: badge.category_id,
          rule: badge.rule,
        }
      : {
          name: "",
          description: "",
          category_id: data.categories[0]?.id ?? 0,
          rule: { kind: "manual" },
        },
  );
  const [picture, setPicture] = useState<PictureDraft>(
    // Only the choices: the drawn picture's URL and shine aren't part of what's sent.
    () => {
      const drawn = badge?.art.picture;
      return drawn
        ? {
            frame: drawn.frame,
            material: drawn.material,
            background: drawn.background,
            emblem: drawn.emblem,
          }
        : NEW_PICTURE;
    },
  );
  const art =
    picture.emblem == null ? undefined : { ...picture, emblem: picture.emblem };
  const options = useArtOptions(open);
  const drawn = usePicturePreview(open ? art : undefined);
  const [mapNames, setMapNames] = useState(
    () => new Map(data.maps.map((map) => [map.id, map.name])),
  );
  const preview = usePreview(open, draft.rule);
  const action = useStaffAction();
  const missing = !draft.name.trim()
    ? "Give it a name."
    : !draft.description.trim()
      ? "Give it a description."
      : !art
        ? "Pick an emblem for its picture."
        : null;

  async function save() {
    if (!art) return;
    const body = { ...draft, art };
    const done = await action.run(
      () =>
        badge
          ? api.PUT("/v1/staff/badges/{id}", {
              params: { path: { id: badge.id } },
              body,
            })
          : api.POST("/v1/staff/badges", { body }),
      "The badge couldn't be saved. Try again.",
    );
    if (done) onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={badge ? `Edit ${badge.name}` : "New badge"}
      footer={
        <div className="flex grow flex-wrap items-center justify-end gap-3">
          {(action.error ?? missing) && (
            <span
              className={classNames(
                "mr-auto text-sm",
                action.error ? "text-danger" : "text-text-muted",
              )}
            >
              {action.error ?? missing}
            </span>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={
              action.busy || missing != null || preview.state === "refused"
            }
            onClick={save}
          >
            {action.busy ? "Saving…" : badge ? "Save" : "Create badge"}
          </Button>
        </div>
      }
    >
      <div className="grid gap-6 md:grid-cols-5">
        <div className="flex flex-col gap-4 md:col-span-3">
          <Field label="Name" hint={`${draft.name.length} / ${MAX_NAME}`}>
            {(id) => (
              <Input
                id={id}
                data-autofocus
                maxLength={MAX_NAME}
                value={draft.name}
                onChange={(event) =>
                  setDraft({ ...draft, name: event.target.value })
                }
              />
            )}
          </Field>
          <Field
            label="Description"
            hint={`${draft.description.length} / ${MAX_DESCRIPTION}`}
          >
            {(id) => (
              <Textarea
                id={id}
                size="sm"
                maxLength={MAX_DESCRIPTION}
                value={draft.description}
                placeholder="What it's for, in a sentence. The requirements are written out under it."
                onChange={(event) =>
                  setDraft({ ...draft, description: event.target.value })
                }
              />
            )}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category">
              {(id) => (
                <Select
                  id={id}
                  value={draft.category_id}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      category_id: Number(event.target.value),
                    })
                  }
                >
                  {data.categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-text-muted text-xs font-bold">Picture</span>
            <div className="border-border rounded-md border p-3">
              {options ? (
                <PicturePicker
                  options={options}
                  value={picture}
                  onChange={setPicture}
                />
              ) : (
                <p className="text-text-subtle text-sm">Loading…</p>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-text-muted text-xs font-bold">Rule</span>
            <RuleEditor
              rule={draft.rule}
              onChange={(rule) => setDraft({ ...draft, rule })}
              choices={{
                styles: data.ranked_styles,
                sets,
                badgeName: draft.name,
                mapNames,
                onMapPicked: (map) =>
                  setMapNames((names) => new Map(names).set(map.id, map.name)),
              }}
            />
          </div>
        </div>
        <div className="md:col-span-2">
          <div className="flex flex-col gap-4 md:sticky md:top-0">
            <Label>Preview</Label>
            <div className="border-border bg-bg flex items-center gap-4 rounded-md border p-4">
              <PicturePreview
                url={drawn.url}
                picture={picture}
                options={options}
                fallback={badge?.art}
                className="size-20"
              />
              <div className="flex min-w-0 flex-col gap-1">
                <span className="font-bold">{draft.name || "Name"}</span>
                <p className="text-text-muted text-sm">
                  {draft.description || "Description"}
                </p>
              </div>
            </div>
            {drawn.url && art && (
              <div className="flex items-end gap-3">
                <PicturePreview
                  url={drawn.url}
                  picture={picture}
                  options={options}
                  className="size-14"
                />
                <PicturePreview
                  url={drawn.url}
                  picture={picture}
                  options={options}
                  className="size-7"
                />
                <span className="text-text-subtle text-xs">
                  In a profile row, and next to a name
                </span>
              </div>
            )}
            {drawn.failed && (
              <p className="text-text-muted text-sm">
                The picture couldn&apos;t be drawn. It tries again as you edit.
              </p>
            )}
            <PreviewText
              preview={preview}
              manual={draft.rule.kind === "manual"}
              holders={badge?.holders}
            />
          </div>
        </div>
      </div>
    </Dialog>
  );
}

type Preview =
  | { state: "waiting" }
  | { state: "unpicked" }
  | { state: "shown"; preview: Schemas["BadgePreview"] }
  | { state: "refused"; reason: string }
  | { state: "failed" };

/** Whether a rule still has a map to pick ("One map" chosen, no map yet). */
function unpicked(rule: Rule): boolean {
  if (rule.kind === "all" || rule.kind === "any")
    return rule.rules.some(unpicked);
  if (rule.kind === "manual") return false;
  return (
    (rule.maps.kind === "map" && !rule.maps.map_id) ||
    (rule.maps.kind === "set" && !rule.maps.set_id)
  );
}

/** The API's preview of `rule`, asked for once editing pauses; an older answer never replaces a newer one. */
function usePreview(open: boolean, rule: Rule): Preview {
  const [preview, setPreview] = useState<Preview>({ state: "waiting" });
  const key = JSON.stringify(rule);
  useEffect(() => {
    if (!open) return;
    const asked: Rule = JSON.parse(key) as Rule;
    if (unpicked(asked)) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      api
        .POST("/v1/staff/badges/preview", {
          body: { rule: asked },
          signal: abort.signal,
        })
        .then((result) => {
          if (result.data) setPreview({ state: "shown", preview: result.data });
          else if (result.response.status === 422)
            setPreview({
              state: "refused",
              reason: `${failureMessage(result.error, "The rule is refused")}.`,
            });
          else setPreview({ state: "failed" });
        })
        .catch(() => {
          if (!abort.signal.aborted) setPreview({ state: "failed" });
        });
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [open, key]);
  return unpicked(rule) ? { state: "unpicked" } : preview;
}

function PreviewText({
  preview,
  manual,
  holders,
}: {
  preview: Preview;
  manual: boolean;
  /** How many have the badge being edited. */
  holders?: number;
}) {
  switch (preview.state) {
    case "waiting":
      return <p className="text-text-subtle text-sm">Reading the rule…</p>;
    case "unpicked":
      return <p className="text-text-muted text-sm">Pick its maps.</p>;
    case "failed":
      return (
        <p className="text-text-muted text-sm">
          The preview couldn&apos;t be loaded. It tries again as you edit.
        </p>
      );
    case "refused":
      return (
        <p className="text-danger motion-enter text-sm" role="status">
          {preview.reason}
        </p>
      );
    case "shown": {
      const { requirements, qualifying } = preview.preview;
      return (
        <>
          <div className="flex flex-col gap-1">
            <span className="text-text-muted text-xs font-bold">
              Requirements
            </span>
            <p key={requirements} className="motion-enter text-sm">
              {requirements}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-text-muted text-xs font-bold">
              Would qualify now
            </span>
            {manual ? (
              <p className="text-text-muted text-sm">
                Nobody: staff award it by hand.
              </p>
            ) : qualifying == null ? (
              <p className="text-text-muted text-sm">
                Too many to count quickly. They still get it, in the background.
              </p>
            ) : (
              <p className="flex items-center gap-2 text-sm">
                <Users aria-hidden className="text-text-subtle size-4" />
                <span className="text-lg font-bold tabular-nums">
                  <CountUp value={qualifying} />
                </span>
                <span className="text-text-muted">
                  {qualifying === 1 ? "player" : "players"}
                </span>
              </p>
            )}
            {holders != null && (
              <p className="text-text-subtle text-xs">
                {holders.toLocaleString("en")} {holders === 1 ? "has" : "have"}{" "}
                it now. A new rule only adds holders; nobody loses the badge.
              </p>
            )}
          </div>
        </>
      );
    }
  }
}

/** The picture as the API drew it, shining as it will; the badge's old picture until an emblem is picked. */
function PicturePreview({
  url,
  picture,
  options,
  fallback,
  className,
}: {
  url?: string;
  picture: PictureDraft;
  options?: ArtOptions;
  fallback?: Schemas["BadgeArt"];
  className: string;
}) {
  if (!url || picture.emblem == null) {
    return (
      <BadgePicture
        art={fallback ?? { placeholder: "star" }}
        className={className}
      />
    );
  }
  const shine =
    options?.materials.find((material) => material.key === picture.material)
      ?.shine ?? "none";
  return (
    <DrawnPicture
      url={url}
      frame={picture.frame}
      shine={shine}
      className={className}
    />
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
