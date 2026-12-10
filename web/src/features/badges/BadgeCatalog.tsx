"use client";
// Every badge by category, as cards. Signed in, the viewer's own are in full colour with when they earned
// them, the rest faded with their progress; signed out, nothing is faded (lead, 2026-12-08). Filters narrow
// to a category, and for a signed-in viewer to earned or not yet: menus rather than buttons, so more choices
// fit later (lead, 2026-12-09). Sorted by category (grouped under headings) or, as one list, by rarity, name,
// or for a signed-in viewer how close they are. Descriptions keep to one line; the dialog has the rest.
import { type CSSProperties, useState } from "react";
import type { Schemas } from "@/api/client";
import { Card, Label } from "@/ui/Card";
import { ChoiceMenu } from "@/ui/ChoiceMenu";
import { BadgeLink } from "./BadgeLink";
import { BadgePicture } from "./BadgePicture";
import { holdersLine } from "./holders";
import { StandingLine } from "./StandingLine";

type Which = "all" | "earned" | "missing";
type Sort = "category" | "rarest" | "common" | "name" | "closest";
type Summary = Schemas["BadgeSummary"];

/** How far along the viewer is: earned ones count as done, so "closest" puts them last among the rest. */
const progress = (badge: Summary) =>
  badge.viewer?.earned_at
    ? -1
    : badge.viewer && badge.viewer.total > 0
      ? badge.viewer.done / badge.viewer.total
      : 0;

const sorters: Record<
  Exclude<Sort, "category">,
  (a: Summary, b: Summary) => number
> = {
  rarest: (a, b) => a.holders - b.holders,
  common: (a, b) => b.holders - a.holders,
  name: (a, b) => a.name.localeCompare(b.name),
  closest: (a, b) => progress(b) - progress(a),
};

export function BadgeCatalog({ list }: { list: Schemas["BadgeList"] }) {
  const [category, setCategory] = useState("all");
  const [which, setWhich] = useState<Which>("all");
  const [sort, setSort] = useState<Sort>("category");
  const all = list.categories.flatMap((c) => c.badges);
  const earned = all.filter((b) => b.viewer?.earned_at).length;
  const keep = (badge: Summary) =>
    which === "all" || (which === "earned") === !!badge.viewer?.earned_at;
  const groups = list.categories
    .filter((c) => category === "all" || String(c.id) === category)
    .map((c) => ({ ...c, badges: c.badges.filter(keep) }))
    .filter((c) => c.badges.length > 0);
  // Any other sort is one list across the chosen categories; ties keep the page's order.
  const flat =
    sort === "category"
      ? undefined
      : groups.flatMap((c) => c.badges).sort(sorters[sort]);

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        {list.categories.length > 1 && (
          <ChoiceMenu
            label="Category"
            value={category}
            onChange={setCategory}
            options={[
              { value: "all", label: "All", detail: String(all.length) },
              ...list.categories.map((c) => ({
                value: String(c.id),
                label: c.name,
                detail: String(c.badges.length),
              })),
            ]}
          />
        )}
        <ChoiceMenu
          label="Sort"
          value={sort}
          onChange={(value) => setSort(value as Sort)}
          options={[
            { value: "category", label: "Category" },
            { value: "rarest", label: "Rarest" },
            { value: "common", label: "Most earned" },
            { value: "name", label: "Name" },
            ...(list.signed_in
              ? [{ value: "closest", label: "Closest to earning" }]
              : []),
          ]}
        />
        {list.signed_in && (
          <>
            <ChoiceMenu
              label="Show"
              value={which}
              onChange={(value) => setWhich(value as Which)}
              options={[
                { value: "all", label: "All" },
                { value: "earned", label: "Earned", detail: String(earned) },
                {
                  value: "missing",
                  label: "Not yet",
                  detail: String(all.length - earned),
                },
              ]}
            />
            <span className="text-text-muted text-sm tabular-nums sm:ml-auto">
              {earned} of {all.length} earned
            </span>
          </>
        )}
      </div>

      {groups.length === 0 && (
        <p className="text-text-muted">No badges here.</p>
      )}
      {flat && <BadgeGrid badges={flat} players={list.players} />}
      {!flat &&
        groups.map((group) => (
          <div key={group.id} className="flex flex-col gap-3">
            {category === "all" && <Label>{group.name}</Label>}
            <BadgeGrid badges={group.badges} players={list.players} />
          </div>
        ))}
    </section>
  );
}

function BadgeGrid({
  badges,
  players,
}: {
  badges: Summary[];
  players: number;
}) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {badges.map((badge, index) => (
        <li
          key={badge.id}
          className="motion-enter"
          style={{ "--motion-delay": `${index * 30}ms` } as CSSProperties}
        >
          <BadgeCard badge={badge} players={players} />
        </li>
      ))}
    </ul>
  );
}

export function BadgeCard({
  badge,
  players,
}: {
  badge: Summary;
  players: number;
}) {
  const viewer = badge.viewer;
  return (
    <BadgeLink
      id={badge.id}
      className="focus-visible:outline-accent block h-full rounded-lg focus-visible:outline-2"
    >
      <Card interactive className="flex h-full items-center gap-4 p-4">
        <BadgePicture
          art={badge.art}
          faded={viewer ? !viewer.earned_at : false}
          className="size-16"
        />
        <div className="flex min-w-0 grow flex-col gap-1">
          <span className="truncate font-bold">{badge.name}</span>
          <p
            className="text-text-muted truncate text-sm"
            title={badge.description}
          >
            {badge.description}
          </p>
          <div className="text-text-subtle mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs tabular-nums">
            {viewer ? (
              <StandingLine standing={viewer} />
            ) : (
              <span className="min-w-0 truncate">{badge.requirements}</span>
            )}
            <span>{holdersLine(badge.holders, players)}</span>
          </div>
        </div>
      </Card>
    </BadgeLink>
  );
}
