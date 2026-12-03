import type { Metadata } from "next";
import { PlayerSearch } from "@/features/players/PlayerSearch";

export const metadata: Metadata = {
  title: "Players",
  description: "Find a player by name or SteamID.",
};

export default function PlayersPage({ searchParams }: PageProps<"/players">) {
  return searchParams.then(({ q, view, page }) => (
    <PlayerSearch
      q={typeof q === "string" ? q : ""}
      banned={view === "banned"}
      page={typeof page === "string" ? page : undefined}
    />
  ));
}
