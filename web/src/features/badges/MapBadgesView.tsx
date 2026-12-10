// A map's Badges view, under its header: every badge that counts this map (the strip on the map's own view shows
// only the first few) and who earned them lately (lead, 2026-12-09).
import { notFound } from "next/navigation";
import { api } from "@/api/client";
import { Label } from "@/ui/Card";
import { BadgeCard } from "./BadgeCatalog";
import { BadgeActivityList } from "./BadgeActivityList";
import { getMapBadges } from "./mapBadges";

export async function MapBadgesView({ name }: { name: string }) {
  const [found, earned] = await Promise.all([
    getMapBadges(name),
    api
      .GET("/v1/maps/{map}/badges/activity", {
        params: { path: { map: name } },
      })
      .then((result) => result.data)
      .catch(() => undefined),
  ]);
  if (!found || !earned) {
    return <p>These badges couldn&apos;t be loaded. Try again in a moment.</p>;
  }
  // The view is offered only for maps with badges; an old link to one without lands on its map page's 404.
  if (found.badges.length === 0) notFound();

  return (
    <>
      <section className="flex flex-col gap-3">
        <Label>Badges on this map</Label>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {found.badges.map((badge) => (
            <li key={badge.id}>
              <BadgeCard badge={badge} players={found.players} />
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-3">
        <Label>Earned lately</Label>
        <BadgeActivityList map={name} first={earned} />
      </section>
    </>
  );
}
