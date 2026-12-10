"use client";
// Awarding a badge to a list of players: paste SteamIDs or profile links, one per line, with a note; check the
// list, which shows who each line is (and which lines are skipped, and why); then confirm.
import { Check, CircleAlert, Minus } from "lucide-react";
import { type CSSProperties, useState } from "react";
import { Avatar } from "@/ui/Avatar";
import { Badge } from "@/ui/Badge";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { DividedList } from "@/ui/Divided";
import { Textarea } from "@/ui/Textarea";
import {
  type MockPlayer,
  oldSiteFirstHolders,
  players,
  type StaffBadge,
} from "./mockStaff";
import { PlaceholderArt } from "./PlaceholderArt";

const example = [
  "76561198087654321",
  "https://steamcommunity.com/profiles/76561198155512345",
  "STEAM_0:0:242094919",
  "[U:1:73034283]",
  "76561198012345678",
  "https://steamcommunity.com/id/zaxx_bhop",
  "76561198999999999",
  "76561198087654321",
  "sandtrap",
].join("\n");

type Line =
  | { text: string; outcome: "award"; player: MockPlayer }
  | { text: string; outcome: "has"; player: MockPlayer }
  | { text: string; outcome: "twice"; player: MockPlayer }
  | { text: string; outcome: "unknown" | "unreadable" | "custom_link" };

const BASE = BigInt("76561197960265728");

/** The SteamID64 a line names, in the forms the API reads, or `undefined`. */
function steamId(text: string): string | undefined {
  const profile = /steamcommunity\.com\/profiles\/(\d{17})/.exec(text);
  if (profile?.[1]) return profile[1];
  if (/^\d{17}$/.test(text)) return text;
  const v2 = /^STEAM_[01]:([01]):(\d+)$/.exec(text);
  if (v2?.[1] && v2[2]) {
    return String(BASE + BigInt(v2[2]) * BigInt(2) + BigInt(v2[1]));
  }
  const v3 = /^\[U:1:(\d+)\]$/.exec(text);
  if (v3?.[1]) return String(BASE + BigInt(v3[1]));
  return undefined;
}

function resolve(text: string): Line[] {
  const seen = new Set<string>();
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line): Line => {
      // A custom profile link needs Steam's Web API to read, and SourceJump has no key for it (lead,
      // 2026-12-07): the line is flagged and skipped.
      if (/steamcommunity\.com\/id\//.test(line)) {
        return { text: line, outcome: "custom_link" };
      }
      const id = steamId(line);
      if (!id) return { text: line, outcome: "unreadable" };
      const player = players.find((p) => p.steamid64 === id);
      if (!player) return { text: line, outcome: "unknown" };
      if (seen.has(id)) return { text: line, outcome: "twice", player };
      seen.add(id);
      if (oldSiteFirstHolders.includes(id)) {
        return { text: line, outcome: "has", player };
      }
      return { text: line, outcome: "award", player };
    });
}

export function AwardDialog({
  badge,
  onClose,
}: {
  badge?: StaffBadge;
  onClose: () => void;
}) {
  const [list, setList] = useState(example);
  const [note, setNote] = useState(
    "Top 50 of the old site's overall ranking on its last day.",
  );
  const [lines, setLines] = useState<Line[]>();
  const [awarded, setAwarded] = useState<number>();
  const awarding = lines?.filter((l) => l.outcome === "award") ?? [];
  const close = () => {
    setLines(undefined);
    setAwarded(undefined);
    onClose();
  };

  return (
    <Dialog
      open={badge != null}
      onClose={close}
      title={`Award ${badge?.name ?? ""}`}
      footer={
        awarded != null ? (
          <Button onClick={close}>Close</Button>
        ) : lines ? (
          <>
            <Button variant="ghost" onClick={() => setLines(undefined)}>
              Back to the list
            </Button>
            <Button
              variant="primary"
              disabled={awarding.length === 0}
              onClick={() => setAwarded(awarding.length)}
            >
              Award to {awarding.length}{" "}
              {awarding.length === 1 ? "player" : "players"}
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!list.trim() || !note.trim()}
              onClick={() => setLines(resolve(list))}
            >
              Check the list
            </Button>
          </>
        )
      }
    >
      {awarded != null ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <span className="relative">
            {badge && (
              <PlaceholderArt
                placeholder={badge.art.placeholder}
                className="size-16"
              />
            )}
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
        <Resolved lines={lines} note={note} />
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
              SteamID64, STEAM_0:…, [U:1:…], or a Steam profile link. Up to
              1,000 lines.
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
              maxLength={300}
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

function Resolved({ lines, note }: { lines: Line[]; note: string }) {
  const count = (outcome: Line["outcome"]) =>
    lines.filter((l) => l.outcome === outcome).length;
  const skipped = lines.length - count("award");
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm">
        <span className="font-bold">{count("award")} get it.</span>{" "}
        {skipped > 0 && (
          <span className="text-text-muted">
            {skipped} {skipped === 1 ? "line is" : "lines are"} skipped.
          </span>
        )}
      </p>
      <DividedList as="ol" className="max-h-96 overflow-y-auto">
        {/* Skipped lines first: they are the ones to look at. */}
        {[
          ...lines.filter((l) => l.outcome !== "award"),
          ...lines.filter((l) => l.outcome === "award"),
        ].map((line, index) => (
          <li
            key={index}
            className="motion-enter flex items-center gap-3 py-2"
            style={{ "--motion-delay": `${index * 25}ms` } as CSSProperties}
          >
            <Outcome line={line} />
            {"player" in line ? (
              <>
                <Avatar name={line.player.name} size="sm" />
                <span className="min-w-0 grow">
                  <span className="font-bold">{line.player.name}</span>{" "}
                  <span className="text-text-subtle font-mono text-xs">
                    {line.text}
                  </span>
                </span>
              </>
            ) : (
              <span className="text-text-muted min-w-0 grow truncate font-mono text-sm">
                {line.text}
              </span>
            )}
            <OutcomeLabel line={line} />
          </li>
        ))}
      </DividedList>
      <p className="text-text-muted text-sm">Note: &ldquo;{note}&rdquo;</p>
    </div>
  );
}

function Outcome({ line }: { line: Line }) {
  if (line.outcome === "award") {
    return <Check aria-hidden className="text-success size-4 shrink-0" />;
  }
  if (
    line.outcome === "unknown" ||
    line.outcome === "unreadable" ||
    line.outcome === "custom_link"
  ) {
    return <CircleAlert aria-hidden className="text-warning size-4 shrink-0" />;
  }
  return <Minus aria-hidden className="text-text-subtle size-4 shrink-0" />;
}

function OutcomeLabel({ line }: { line: Line }) {
  switch (line.outcome) {
    case "award":
      return null;
    case "has":
      return <Badge>Has it</Badge>;
    case "twice":
      return <Badge>Listed twice</Badge>;
    case "unknown":
      return <Badge tone="warning">Not on SourceJump</Badge>;
    case "unreadable":
      return <Badge tone="warning">Not a SteamID</Badge>;
    case "custom_link":
      return (
        <span className="text-warning shrink-0 text-right text-xs">
          Use the SteamID or /profiles/ link
        </span>
      );
  }
}
