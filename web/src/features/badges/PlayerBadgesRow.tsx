// A profile's badges row, loaded on the server: nothing when the player has none, or when the API can't be
// reached (the rest of the profile still shows).
import { api } from "@/api/client";
import { ProfileBadges } from "./ProfileBadges";

export async function PlayerBadgesRow({
  steamid64,
  owner,
}: {
  steamid64: string;
  owner: boolean;
}) {
  const result = await api
    .GET("/v1/players/{player}/badges", {
      params: { path: { player: steamid64 } },
    })
    .catch(() => undefined);
  const badges = result?.data?.badges;
  if (!badges || badges.length === 0) return null;
  return (
    <ProfileBadges
      // A fresh row after the owner's order or their badges change on the server.
      key={badges.map((b) => b.id).join()}
      steamid64={steamid64}
      badges={badges}
      owner={owner}
    />
  );
}
