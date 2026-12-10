"use client";
// Awarding a badge to a list of players: paste SteamIDs or profile links, one per line, with a note; the API
// says who each line is and which are skipped, and why; then confirm. The award is one staff log entry.
import { Check, CircleAlert, Minus } from "lucide-react";
import { type CSSProperties, useState } from "react";
import { api, failureMessage, type Schemas } from "@/api/client";
import { BadgePicture } from "@/features/badges/BadgePicture";
import { Avatar } from "@/ui/Avatar";
import { Badge } from "@/ui/Badge";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { DividedList } from "@/ui/Divided";
import { Textarea } from "@/ui/Textarea";
import { useStaffAction } from "../useStaffAction";

type Line = Schemas["CheckedLine"];

/** As the API's limit for `player_badges.note`. */
const MAX_NOTE = 300;

export function AwardDialog({
  badge,
  onClose,
}: {
  badge?: Schemas["StaffBadge"];
  onClose: () => void;
}) {
  const [list, setList] = useState("");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<Line[]>();
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string>();
  const [awarded, setAwarded] = useState<number>();
  const action = useStaffAction();
  const getting = lines?.filter((line) => line.outcome === "award") ?? [];

  async function check() {
    if (!badge) return;
    setChecking(true);
    setCheckError(undefined);
    const result = await api
      .POST("/v1/staff/badges/{id}/awards/check", {
        params: { path: { id: badge.id } },
        body: { lines: list },
      })
      .catch(() => undefined);
    setChecking(false);
    if (result?.data) setLines(result.data.lines);
    else
      setCheckError(
        failureMessage(
          result?.error,
          "The list couldn't be checked. Try again.",
        ),
      );
  }

  async function award() {
    if (!badge) return;
    const result = await action.run(
      () =>
        api.POST("/v1/staff/badges/{id}/awards", {
          params: { path: { id: badge.id } },
          body: {
            players: getting.flatMap((line) =>
              line.player ? [line.player.steamid64] : [],
            ),
            note,
          },
        }),
      "The badge couldn't be awarded. Try again.",
    );
    if (result && result !== true) setAwarded(result.awarded);
  }

  return (
    <Dialog
      open={badge != null}
      onClose={onClose}
      title={`Award ${badge?.name ?? ""}`}
      footer={
        awarded != null ? (
          <Button onClick={onClose}>Close</Button>
        ) : lines ? (
          <>
            {action.error && (
              <span className="text-danger mr-auto text-sm">
                {action.error}
              </span>
            )}
            <Button variant="ghost" onClick={() => setLines(undefined)}>
              Back to the list
            </Button>
            <Button
              variant="primary"
              disabled={getting.length === 0 || action.busy}
              onClick={award}
            >
              Award to {getting.length}{" "}
              {getting.length === 1 ? "player" : "players"}
            </Button>
          </>
        ) : (
          <>
            {checkError && (
              <span className="text-danger mr-auto text-sm">{checkError}</span>
            )}
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!list.trim() || !note.trim() || checking}
              onClick={check}
            >
              {checking ? "Checking…" : "Check the list"}
            </Button>
          </>
        )
      }
    >
      {awarded != null ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <span className="relative">
            {badge && <BadgePicture art={badge.art} className="size-16" />}
            <span className="motion-ripple border-accent pointer-events-none absolute inset-0 rounded-md border-2" />
          </span>
          <p className="font-bold">
            Awarded {badge?.name} to {awarded}{" "}
            {awarded === 1 ? "player" : "players"}.
          </p>
          <p className="text-text-muted text-sm">
            It shows on their profiles now, and in the staff log with your note.
          </p>
        </div>
      ) : lines ? (
        <Checked lines={lines} note={note} />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="award-list"
              className="text-text-muted text-xs font-bold"
            >
              Players, one per line
            </label>
            <Textarea
              id="award-list"
              data-autofocus
              value={list}
              onChange={(event) => setList(event.target.value)}
              className="font-mono"
            />
            <p className="text-text-subtle text-xs">
              SteamID64, STEAM_0:…, [U:1:…], or a steamcommunity.com/profiles/
              link. Up to 1,000 lines.
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <label
              htmlFor="award-note"
              className="text-text-muted text-xs font-bold"
            >
              Note (required)
            </label>
            <Textarea
              id="award-note"
              size="sm"
              maxLength={MAX_NOTE}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            <p className="text-text-subtle text-xs">
              Why these players get it. Kept with each award and in the staff
              log.
            </p>
          </div>
        </div>
      )}
    </Dialog>
  );
}

function Checked({ lines, note }: { lines: Line[]; note: string }) {
  const getting = lines.filter((line) => line.outcome === "award").length;
  const skipped = lines.length - getting;
  // Skipped lines first: they're the ones to look at.
  const ordered = [
    ...lines.filter((line) => line.outcome !== "award"),
    ...lines.filter((line) => line.outcome === "award"),
  ];
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm">
        <span className="font-bold">{getting} get it.</span>{" "}
        {skipped > 0 && (
          <span className="text-text-muted">
            {skipped} {skipped === 1 ? "line is" : "lines are"} skipped.
          </span>
        )}
      </p>
      <DividedList as="ol" className="max-h-96 overflow-y-auto">
        {ordered.map((line, index) => (
          <li
            key={index}
            className="motion-enter flex items-center gap-3 py-2"
            style={
              {
                "--motion-delay": `${Math.min(index, 20) * 25}ms`,
              } as CSSProperties
            }
          >
            <OutcomeIcon outcome={line.outcome} />
            {line.player ? (
              <>
                <Avatar
                  name={line.player.name}
                  src={line.player.avatar_url ?? undefined}
                  size="sm"
                />
                <span className="min-w-0 grow">
                  <span className="font-bold">{line.player.name}</span>{" "}
                  <span className="text-text-subtle font-mono text-xs break-all">
                    {line.text}
                  </span>
                </span>
              </>
            ) : (
              <span className="text-text-muted min-w-0 grow font-mono text-sm break-all">
                {line.text}
              </span>
            )}
            <OutcomeLabel outcome={line.outcome} />
          </li>
        ))}
      </DividedList>
      <p className="text-text-muted text-sm">
        Note: &ldquo;{note.trim()}&rdquo;
      </p>
    </div>
  );
}

function OutcomeIcon({ outcome }: { outcome: Line["outcome"] }) {
  if (outcome === "award") {
    return <Check aria-hidden className="text-success size-4 shrink-0" />;
  }
  if (outcome === "has_it" || outcome === "listed_twice") {
    return <Minus aria-hidden className="text-text-subtle size-4 shrink-0" />;
  }
  return <CircleAlert aria-hidden className="text-warning size-4 shrink-0" />;
}

function OutcomeLabel({ outcome }: { outcome: Line["outcome"] }) {
  switch (outcome) {
    case "award":
      return null;
    case "has_it":
      return <Badge>Has it</Badge>;
    case "listed_twice":
      return <Badge>Listed twice</Badge>;
    case "unknown":
      return <Badge tone="warning">Not on SourceJump</Badge>;
    case "custom_link":
      return (
        <span className="text-warning shrink-0 text-right text-xs">
          Use the SteamID or /profiles/ link
        </span>
      );
    case "unreadable":
      return <Badge tone="warning">Not a SteamID</Badge>;
  }
}
