"use client";
// The badges mockup's sections and their shared state: the profile's order and which badge's dialog is open,
// and from where. Pictures are the API renderer's own; the data is made up.
import { useRef, useState } from "react";
import { Card, Label } from "@/ui/Card";
import { BadgeCatalog } from "./BadgeCatalog";
import { BadgeDialog, type Holder } from "./BadgeDialog";
import { FrameSets } from "./FrameSets";
import { MapBadges } from "./MapBadges";
import { MaterialShowcase } from "./MaterialShowcase";
import { asVisitor, mockBadges, profileOrder } from "./mockBadges";
import { ProfileBadges } from "./ProfileBadges";
import { StyleStudy } from "./StyleStudy";

interface Opened {
  id: string;
  /** Opened from bhopper's profile by another signed-in player. */
  visitor: boolean;
}

export function BadgesMockup() {
  const [order, setOrder] = useState(profileOrder);
  const [opened, setOpened] = useState<Opened>();
  const catalog = useRef<HTMLDivElement>(null);
  const earned = mockBadges.filter((b) => b.earned);
  const showAll = () => catalog.current?.scrollIntoView({ behavior: "smooth" });

  const badge = mockBadges.find((b) => b.id === opened?.id);
  const holder: Holder | undefined =
    badge && opened?.visitor
      ? { name: "bhopper", earned: badge.earned }
      : undefined;

  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold">Badges mockup</h1>
        <p className="text-text-muted max-w-3xl">
          The player pages for badges, on made-up data. The pictures are drawn
          by the site&apos;s own renderer. Click any badge to open its dialog.
          Nothing here is saved.
        </p>
      </header>

      <section className="flex flex-col gap-3">
        <Label>Profile · the owner&apos;s view</Label>
        <Card>
          <ProfileBadges
            name="bhopper"
            owner
            badges={earned}
            order={order}
            onOrderChange={setOrder}
            onOpen={(id) => setOpened({ id, visitor: false })}
            onShowAll={showAll}
          />
        </Card>
      </section>

      <section className="flex flex-col gap-3">
        <Label>Profile · another player&apos;s view</Label>
        <Card>
          <ProfileBadges
            name="bhopper"
            owner={false}
            badges={earned}
            order={order}
            onOrderChange={setOrder}
            onOpen={(id) => setOpened({ id, visitor: true })}
            onShowAll={showAll}
          />
        </Card>
      </section>

      <section ref={catalog} className="flex scroll-mt-24 flex-col gap-3">
        <Label>Badges page</Label>
        <BadgeCatalog
          badges={mockBadges}
          onOpen={(id) => setOpened({ id, visitor: false })}
        />
      </section>

      <section className="flex flex-col gap-3">
        <Label>Map page</Label>
        <MapBadges onOpen={(id) => setOpened({ id, visitor: false })} />
      </section>

      <section className="border-border flex flex-col gap-12 border-t pt-10">
        <p className="text-text-muted max-w-3xl text-sm">
          Earlier studies, kept for reference: the frame set and style were
          settled on 7 December.
        </p>
        <FrameSets />
        <StyleStudy />
        <MaterialShowcase />
      </section>

      <BadgeDialog
        badge={badge && (opened?.visitor ? asVisitor(badge) : badge)}
        holder={holder}
        onClose={() => setOpened(undefined)}
      />
    </>
  );
}
