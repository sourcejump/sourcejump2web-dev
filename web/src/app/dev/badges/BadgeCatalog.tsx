"use client";
// The badges page: every badge by category, with the viewer's own faded until earned and their progress shown.
// Retired badges aren't listed; they stay on their holders' profiles. Signed out, nothing is faded.
import { type CSSProperties, useState } from "react";
import { Card, Label } from "@/ui/Card";
import { Segmented } from "@/ui/Segmented";
import { BadgeArt, formatDate, ProgressBar } from "./BadgeArt";
import {
  categories,
  holdersLine,
  type MockBadge,
  progress,
} from "./mockBadges";

type Shown = "all" | "earned" | "missing";

export function BadgeCatalog({
  badges: all,
  onOpen,
}: {
  badges: MockBadge[];
  onOpen: (id: string) => void;
}) {
  const [category, setCategory] = useState("all");
  const [shown, setShown] = useState<Shown>("all");
  const badges = all.filter((b) => !b.retired);
  const earnedCount = badges.filter((b) => b.earned).length;
  const matching = badges.filter(
    (b) =>
      (category === "all" || b.category === category) &&
      (shown === "all" || (shown === "earned") === !!b.earned),
  );
  const groups = categories
    .map((name) => ({
      name,
      badges: matching.filter((b) => b.category === name),
    }))
    .filter((group) => group.badges.length > 0);

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label="Category"
          value={category}
          onChange={setCategory}
          options={[
            { value: "all", label: "All" },
            ...categories.map((c) => ({ value: c, label: c })),
          ]}
        />
        <Segmented
          label="Which badges"
          value={shown}
          onChange={(value) => setShown(value as Shown)}
          options={[
            { value: "all", label: "All" },
            { value: "earned", label: "Earned" },
            { value: "missing", label: "Not yet" },
          ]}
        />
        <span className="text-text-muted ml-auto text-sm tabular-nums">
          {earnedCount} of {badges.length} earned
        </span>
      </div>

      {groups.map((group) => (
        <div key={group.name} className="flex flex-col gap-3">
          {category === "all" && <Label>{group.name}</Label>}
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {group.badges.map((badge, index) => (
              <li
                key={badge.id}
                className="motion-enter"
                style={{ "--motion-delay": `${index * 30}ms` } as CSSProperties}
              >
                <BadgeCard badge={badge} onOpen={() => onOpen(badge.id)} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function BadgeCard({
  badge,
  onOpen,
}: {
  badge: MockBadge;
  onOpen: () => void;
}) {
  const counted = progress(badge);
  return (
    <Card
      interactive
      className="flex h-full cursor-pointer items-center gap-4 p-4"
      onClick={onOpen}
    >
      <BadgeArt badge={badge} faded={!badge.earned} className="size-16" />
      <div className="flex min-w-0 grow flex-col gap-1">
        <button
          type="button"
          onClick={onOpen}
          className="focus-visible:outline-accent self-start text-left font-bold focus-visible:outline-2"
        >
          {badge.name}
        </button>
        <p className="text-text-muted line-clamp-2 text-sm">
          {badge.description}
        </p>
        <div className="text-text-subtle mt-1 flex items-center gap-3 text-xs tabular-nums">
          {badge.earned ? (
            <span className="text-success">
              Earned {formatDate(badge.earned.date)}
            </span>
          ) : counted ? (
            <>
              <ProgressBar
                done={counted.done}
                total={counted.total}
                className="w-16"
              />
              <span>
                {counted.done} / {counted.total}
              </span>
            </>
          ) : (
            <span>Not yet</span>
          )}
          <span className="ml-auto">{holdersLine(badge)}</span>
        </div>
      </div>
    </Card>
  );
}
