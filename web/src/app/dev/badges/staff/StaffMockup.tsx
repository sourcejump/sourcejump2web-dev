"use client";
// The badges staff mockup's sections: the badges page with its Badges / Manage switch (editor in either layout,
// categories, map sets, staff log), a player's Manage view and a map's Manage view, on made-up data.
import { type CSSProperties, useState } from "react";
import { Avatar } from "@/ui/Avatar";
import { Card, Label } from "@/ui/Card";
import { DividedList } from "@/ui/Divided";
import { Segmented } from "@/ui/Segmented";
import { CategoriesCard } from "./Categories";
import { type EditorLayout, ManageBadges } from "./ManageBadges";
import { MapPageSets, MapSetDialog, MapSetsCard } from "./MapSets";
import { requirements } from "./mockRule";
import {
  categories,
  type MockMapSet,
  staffBadges,
  staffLog,
} from "./mockStaff";
import { PlaceholderArt } from "./PlaceholderArt";
import { PlayerBadges } from "./PlayerBadges";

export function StaffMockup() {
  const [view, setView] = useState<"badges" | "manage">("manage");
  const [layout, setLayout] = useState<EditorLayout>("panel");
  const [badges, setBadges] = useState(staffBadges);
  const [editingSet, setEditingSet] = useState<MockMapSet>();

  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold">Badges staff tools mockup</h1>
        <p className="text-text-muted max-w-3xl">
          Made-up badges, sets and players. The requirements text and the
          refusals follow the real rule code; the &ldquo;would qualify&rdquo;
          numbers are invented. Pictures are placeholders until the art script
          exists. Nothing here is saved.
        </p>
      </header>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Label>Badges page</Label>
          <div className="flex flex-wrap items-center gap-3">
            {view === "manage" && (
              <Segmented
                label="Editor layout"
                value={layout}
                onChange={(value) => setLayout(value as EditorLayout)}
                options={[
                  { value: "panel", label: "A · Panel beside the list" },
                  { value: "dialog", label: "B · Dialog over the list" },
                ]}
              />
            )}
            {/* Stands in for the page header's PathTabs, as on a map or player page. */}
            <Segmented
              label="View"
              value={view}
              onChange={(value) => setView(value as "badges" | "manage")}
              options={[
                { value: "badges", label: "Badges" },
                { value: "manage", label: "Manage" },
              ]}
            />
          </div>
        </div>

        {view === "badges" ? (
          <PublicList badges={badges} />
        ) : (
          <div key="manage" className="motion-enter flex flex-col gap-6">
            <ManageBadges
              badges={badges}
              onBadgesChange={setBadges}
              layout={layout}
            />
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <CategoriesCard />
              <MapSetsCard onEdit={setEditingSet} />
            </div>
            <StaffLogCard />
          </div>
        )}
        <MapSetDialog
          set={editingSet}
          onClose={() => setEditingSet(undefined)}
        />
      </section>

      <section className="flex flex-col gap-4">
        <Label>Player page, Manage view (kiwi)</Label>
        <PlayerBadges player="kiwi" />
      </section>

      <section className="flex flex-col gap-4">
        <Label>Map page, Manage view (bhop_lego3)</Label>
        <MapPageSets map="bhop_lego3" />
      </section>
    </>
  );
}

/** The badges page as everyone sees it, kept plain: slice 4 gives it its look. Retired badges aren't listed. */
function PublicList({ badges }: { badges: typeof staffBadges }) {
  return (
    <div key="badges" className="motion-enter flex flex-col gap-6">
      {categories.map((category) => {
        const shown = badges.filter(
          (b) => b.categoryId === category.id && !b.retired,
        );
        if (shown.length === 0) return null;
        return (
          <div key={category.id} className="flex flex-col gap-3">
            <Label>{category.name}</Label>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((badge, index) => (
                <li
                  key={badge.id}
                  className="motion-enter"
                  style={
                    { "--motion-delay": `${index * 30}ms` } as CSSProperties
                  }
                >
                  <Card className="flex h-full items-center gap-4 p-4">
                    <PlaceholderArt
                      placeholder={badge.art.placeholder}
                      className="size-12"
                    />
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="font-bold">{badge.name}</span>
                      <p className="text-text-muted text-sm">
                        {requirements(badge.rule)}
                      </p>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function StaffLogCard() {
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Label>Staff log</Label>
        <p className="text-text-muted text-sm">
          Badges, awards, categories and map sets, newest first.
        </p>
      </div>
      <DividedList>
        {staffLog.map((line, index) => (
          <li key={index} className="flex items-baseline gap-4 py-3">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="flex items-center gap-2">
                <Avatar name={line.actor} size="sm" />
                <span>
                  <span className="text-accent font-bold">{line.actor}</span>{" "}
                  {line.text}
                </span>
              </p>
              {line.note && (
                <p className="text-text-subtle pl-8 text-sm">
                  &ldquo;{line.note}&rdquo;
                </p>
              )}
            </div>
            <span className="text-text-subtle text-sm whitespace-nowrap">
              {line.since}
            </span>
          </li>
        ))}
      </DividedList>
    </Card>
  );
}
