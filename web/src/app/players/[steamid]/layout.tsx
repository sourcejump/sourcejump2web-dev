// A player's pages: the header stays while the profile and the Manage view swap beneath it.
import { PlayerHeader } from "@/features/players/PlayerHeader";
import { Page } from "@/ui/Page";

export default function PlayerLayout({
  params,
  children,
}: LayoutProps<"/players/[steamid]">) {
  return (
    <Page
      width="fill"
      className="mx-auto max-w-(--breakpoint-2xl) gap-4 px-4 py-5 lg:px-6 lg:py-6"
    >
      {params.then(({ steamid }) => (
        <PlayerHeader steamid={decodeURIComponent(steamid)} />
      ))}
      {children}
    </Page>
  );
}
