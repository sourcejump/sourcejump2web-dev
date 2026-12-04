// A map's pages: the banner and header stay while the map's view, its Zones and its Manage view swap beneath them.
import { MapHeader } from "@/features/maps/MapHeader";
import { Page } from "@/ui/Page";

export default function MapLayout({
  params,
  children,
}: LayoutProps<"/maps/[map]">) {
  return (
    <Page
      width="fill"
      className="mx-auto max-w-(--breakpoint-2xl) gap-4 px-4 py-5 lg:px-6 lg:py-6"
    >
      {params.then(({ map }) => (
        <MapHeader name={decodeURIComponent(map)} />
      ))}
      {children}
    </Page>
  );
}
