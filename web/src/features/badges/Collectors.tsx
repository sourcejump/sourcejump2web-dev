// The badges page's Collectors view: players by badges earned by runs. Staff awards don't count, so the board
// can't be climbed by hand (lead, 2026-12-09). Read at request time, with the session for the viewer's place.
import { connection } from "next/server";
import { api } from "@/api/client";
import { sessionHeaders } from "@/features/auth/signedInPlayer";
import { CollectorList } from "./CollectorList";

export async function Collectors() {
  await connection();
  const headers = (await sessionHeaders()) ?? undefined;
  const first = await api
    .GET("/v1/badges/collectors", { headers })
    .then((result) => result.data)
    .catch(() => undefined);
  if (!first) {
    return <p>Collectors couldn&apos;t be loaded. Try again in a moment.</p>;
  }
  return <CollectorList first={first} />;
}
