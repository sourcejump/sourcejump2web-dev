"use client";

import { Plus, Trash2 } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { api, type Schemas } from "@/api/client";
import { profileBadgeIcons } from "@/features/players/ProfileBadges";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Input } from "@/ui/Input";
import { Select } from "@/ui/Select";
import { useStaffAction } from "../useStaffAction";

type Badge = Schemas["ProfileBadge"];
type Icon = Schemas["BadgeIcon"];
const icons: Icon[] = ["badge", "star", "medal", "trophy"];

export function ManageBadges({
  player,
  badges,
}: {
  player: Schemas["PlayerRef"];
  badges: Badge[];
}) {
  const [mode, setMode] = useState<"add" | Badge | null>(null);
  const [title, setTitle] = useState("");
  const [icon, setIcon] = useState<Icon>("badge");
  const [reason, setReason] = useState("");
  const action = useStaffAction();
  const formId = useId();
  const adding = mode === "add";
  const SelectedIcon = profileBadgeIcons[icon];

  function start(next: "add" | Badge) {
    setMode(next);
    setTitle("");
    setIcon("badge");
    setReason("");
    action.clearError();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!mode || action.busy) return;
    const done =
      mode === "add"
        ? await action.run(
            () =>
              api.POST("/v1/staff/players/{player}/badges", {
                params: { path: { player: player.steamid64 } },
                body: { title, icon, reason },
              }),
            "The badge couldn't be awarded.",
          )
        : await action.run(
            () =>
              api.DELETE("/v1/staff/players/{player}/badges/{id}", {
                params: { path: { player: player.steamid64, id: mode.id } },
                body: { reason },
              }),
            "The badge couldn't be removed.",
          );
    if (done) setMode(null);
  }

  return (
    <div className="flex min-w-0 flex-col items-start gap-3">
      <Button
        size="sm"
        onClick={() => start("add")}
        disabled={badges.length >= 24}
      >
        <Plus aria-hidden /> Award badge
      </Button>
      {badges.length === 0 ? (
        <p className="text-text-muted text-sm">
          No badges on this profile yet.
        </p>
      ) : (
        <ul className="divide-border w-full divide-y">
          {badges.map((badge) => {
            const BadgeIcon = profileBadgeIcons[badge.icon];
            return (
              <li
                key={badge.id}
                className="flex items-center justify-between gap-2 py-2"
              >
                <span className="flex min-w-0 items-center gap-2 text-sm wrap-anywhere">
                  <BadgeIcon
                    aria-hidden
                    className="text-accent size-4 shrink-0"
                  />
                  {badge.title}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => start(badge)}
                  aria-label={`Remove ${badge.title}`}
                >
                  <Trash2 aria-hidden /> Remove
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <Dialog
        open={mode !== null}
        onClose={() => setMode(null)}
        title={
          adding
            ? `Award a badge to ${player.name}`
            : `Remove badge from ${player.name}`
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setMode(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form={formId}
              disabled={action.busy}
            >
              {adding ? "Award badge" : "Remove badge"}
            </Button>
          </>
        }
      >
        <form id={formId} onSubmit={submit} className="flex flex-col gap-3">
          {adding ? (
            <>
              <label className="flex flex-col gap-1.5 text-sm">
                Badge title
                <Input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={48}
                  required
                  data-autofocus
                />
              </label>
              <label className="flex flex-col gap-1.5 text-sm">
                Icon
                <Select
                  value={icon}
                  onChange={(event) => setIcon(event.target.value as Icon)}
                >
                  {icons.map((option) => (
                    <option key={option} value={option}>
                      {option[0]?.toUpperCase()}
                      {option.slice(1)}
                    </option>
                  ))}
                </Select>
              </label>
              <div className="text-text-muted flex items-center gap-2 text-sm">
                <SelectedIcon aria-hidden className="text-accent size-4" />
                {title.trim() || "Badge preview"}
              </div>
            </>
          ) : (
            mode && (
              <p className="text-text-muted text-sm">
                Remove {mode.title} from this player&apos;s public profile.
              </p>
            )
          )}
          <label className="flex flex-col gap-1.5 text-sm">
            Reason, for the staff log
            <Input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              required
              maxLength={500}
            />
          </label>
          {action.error && (
            <p role="alert" className="text-danger text-sm">
              {action.error}
            </p>
          )}
        </form>
      </Dialog>
    </div>
  );
}
