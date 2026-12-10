// A map's Badges view, for everyone, under the map's header.
import type { Metadata } from "next";
import { MapBadgesView } from "@/features/badges/MapBadgesView";
import { PageView } from "@/ui/Page";

export async function generateMetadata({
  params,
}: PageProps<"/maps/[map]/badges">): Promise<Metadata> {
  return { title: `Badges on ${decodeURIComponent((await params).map)}` };
}

export default function MapBadgesPage({
  params,
}: PageProps<"/maps/[map]/badges">) {
  return (
    <PageView>
      {params.then(({ map }) => (
        <MapBadgesView name={decodeURIComponent(map)} />
      ))}
    </PageView>
  );
}
