"use client";
// The map page's badges and sets, shown two ways for the lead to pick: a strip under the map's description,
// above its boards (recommended), or a section of cards under the boards. A set opens a dialog of its maps
// with the viewer's finishes.
import { Check } from "lucide-react";
import { type CSSProperties, useState } from "react";
import { Button } from "@/ui/Button";
import { Card, Label } from "@/ui/Card";
import { Dialog } from "@/ui/Dialog";
import { Medal } from "@/ui/Medal";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/ui/Table";
import { TierBadge } from "@/ui/TierBadge";
import { BadgeArt, ProgressBar } from "./BadgeArt";
import { RequiredMaps } from "./BadgeDialog";
import { mapPage, type MockBadge, mockBadges, progress } from "./mockBadges";

type MapSet = (typeof mapPage.sets)[number];

export function MapBadges({ onOpen }: { onOpen: (id: string) => void }) {
  const [openSet, setOpenSet] = useState<MapSet>();
  const badges = mapPage.badges.map((id) =>
    mockBadges.find((b) => b.id === id)!,
  );

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <span className="text-text-muted text-sm">
          A · Strip under the description, above the boards (recommended)
        </span>
        <Card className="flex flex-col gap-6">
          <MapHeaderStandIn />
          <p className="text-text-muted max-w-prose">
            The second lego map: short, bright and quick.
          </p>
          <BadgeStrip badges={badges} onOpen={onOpen} onOpenSet={setOpenSet} />
          <BoardStandIn />
        </Card>
      </div>

      <div className="flex flex-col gap-3">
        <span className="text-text-muted text-sm">
          B · Its own section under the boards
        </span>
        <Card className="flex flex-col gap-6">
          <BoardStandIn />
          <BadgeSection
            badges={badges}
            onOpen={onOpen}
            onOpenSet={setOpenSet}
          />
        </Card>
      </div>

      <Dialog
        open={openSet !== undefined}
        onClose={() => setOpenSet(undefined)}
        title={openSet?.name ?? ""}
        footer={
          <Button variant="ghost" onClick={() => setOpenSet(undefined)}>
            Close
          </Button>
        }
      >
        {openSet && <SetMaps set={openSet} />}
      </Dialog>
    </div>
  );
}

/** Compact: each badge as picture, name and the viewer's standing; the sets as chips after them. */
function BadgeStrip({
  badges,
  onOpen,
  onOpenSet,
}: {
  badges: MockBadge[];
  onOpen: (id: string) => void;
  onOpenSet: (set: MapSet) => void;
}) {
  return (
    <section className="flex flex-col gap-3">
      <Label>Badges on this map</Label>
      <ul className="flex flex-wrap gap-2">
        {badges.map((badge, index) => (
          <li
            key={badge.id}
            className="motion-enter"
            style={{ "--motion-delay": `${index * 40}ms` } as CSSProperties}
          >
            <button
              type="button"
              onClick={() => onOpen(badge.id)}
              className="border-border bg-surface hover:border-border-strong focus-visible:outline-accent motion-lift flex items-center gap-3 rounded-md border py-1.5 pr-4 pl-1.5 text-left focus-visible:outline-2"
            >
              <BadgeArt
                badge={badge}
                faded={!badge.earned}
                className="size-10"
              />
              <span className="flex flex-col">
                <span className="text-sm font-bold">{badge.name}</span>
                <Standing badge={badge} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="text-text-muted flex flex-wrap items-center gap-2 text-sm">
        In sets
        {mapPage.sets.map((set) => (
          <button
            key={set.name}
            type="button"
            onClick={() => onOpenSet(set)}
            className="border-border hover:border-border-strong hover:text-text focus-visible:outline-accent rounded-sm border px-2 py-0.5 focus-visible:outline-2"
          >
            {set.name}{" "}
            <span className="text-text-subtle tabular-nums">
              {setSize(set)}
            </span>
          </button>
        ))}
      </p>
    </section>
  );
}

/** Roomier: the badges page's cards, a column of sets beside them. */
function BadgeSection({
  badges,
  onOpen,
  onOpenSet,
}: {
  badges: MockBadge[];
  onOpen: (id: string) => void;
  onOpenSet: (set: MapSet) => void;
}) {
  return (
    <section className="grid gap-6 lg:grid-cols-4">
      <div className="flex flex-col gap-3 lg:col-span-3">
        <Label>Badges on this map</Label>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {badges.map((badge) => (
            <li key={badge.id}>
              <Card
                interactive
                className="flex h-full cursor-pointer items-center gap-4 p-4"
                onClick={() => onOpen(badge.id)}
              >
                <BadgeArt
                  badge={badge}
                  faded={!badge.earned}
                  className="size-14"
                />
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="font-bold">{badge.name}</span>
                  <span className="text-text-muted line-clamp-2 text-sm">
                    {badge.description}
                  </span>
                  <Standing badge={badge} />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col gap-3">
        <Label>In sets</Label>
        <ul className="flex flex-col gap-2">
          {mapPage.sets.map((set) => (
            <li key={set.name}>
              <button
                type="button"
                onClick={() => onOpenSet(set)}
                className="border-border hover:border-border-strong focus-visible:outline-accent flex w-full items-center justify-between rounded-md border px-3 py-2 text-left focus-visible:outline-2"
              >
                {set.name}
                <span className="text-text-subtle text-sm tabular-nums">
                  {setSize(set)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** "Earned", the viewer's count towards it, or "Not yet". */
function Standing({ badge }: { badge: MockBadge }) {
  const counted = progress(badge);
  if (badge.earned) {
    return (
      <span className="text-success flex items-center gap-1 text-xs">
        <Check className="size-3.5" aria-hidden />
        Earned
      </span>
    );
  }
  if (counted) {
    return (
      <span className="text-text-subtle flex items-center gap-2 text-xs tabular-nums">
        <ProgressBar
          done={counted.done}
          total={counted.total}
          className="w-12"
        />
        {counted.done} / {counted.total}
      </span>
    );
  }
  return <span className="text-text-subtle text-xs">Not yet</span>;
}

function setSize(set: MapSet): string {
  const old = mockBadges.find((b) => b.id === "old-school")!.requirement;
  const count = set.maps.length || (old.kind === "maps" ? old.maps.length : 0);
  return `${count} maps`;
}

function SetMaps({ set }: { set: MapSet }) {
  const old = mockBadges.find((b) => b.id === "old-school")!.requirement;
  const lego = mockBadges.find((b) => b.id === "lego-trilogy")!.requirement;
  const maps =
    set.name === "Lego"
      ? lego.kind === "maps"
        ? lego.maps
        : []
      : old.kind === "maps"
        ? old.maps
        : [];
  const done = maps.filter((m) => m.finish).length;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-text-muted text-sm tabular-nums">
        You&apos;ve finished {done} of {maps.length}.
      </p>
      <RequiredMaps maps={maps} />
    </div>
  );
}

/** Enough of the real map header for placement. */
function MapHeaderStandIn() {
  return (
    <header className="flex items-center gap-3">
      <h2 className="text-3xl font-bold">{mapPage.name}</h2>
      <TierBadge tier={mapPage.tier} tierCount={6} />
    </header>
  );
}

/** A few rows of a leaderboard, so the section's place relative to the boards shows. */
function BoardStandIn() {
  const rows = [
    ["kz_lynx", "54.120"],
    ["bhopper", "58.912"],
    ["mosquito", "59.004"],
  ];
  return (
    <Table>
      <TableHead>
        <tr>
          <TableHeaderCell>#</TableHeaderCell>
          <TableHeaderCell>Player</TableHeaderCell>
          <TableHeaderCell numeric>Time</TableHeaderCell>
        </tr>
      </TableHead>
      <TableBody>
        {rows.map(([name, time], i) => (
          <TableRow key={name}>
            <TableCell>
              <Medal placement={i + 1} />
            </TableCell>
            <TableCell>{name}</TableCell>
            <TableCell numeric>{time}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
