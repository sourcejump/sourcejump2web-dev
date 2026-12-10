// The badges page's data: every badge that can still be earned, by category, with the signed-in viewer's
// standing on each. Read on the server with the request's session; the staff tools live in the Manage view
// beside it (`/badges/manage`).
import { connection } from "next/server";
import { api } from "@/api/client";
import { sessionHeaders } from "@/features/auth/signedInPlayer";
import { BadgeCatalog } from "./BadgeCatalog";

export async function BadgeList() {
  // At request time: the API isn't reachable while the site is built.
  await connection();
  const headers = (await sessionHeaders()) ?? undefined;
  const result = await api
    .GET("/v1/badges", { headers })
    .catch(() => undefined);
  const list = result?.data;
  if (!list) {
    return <p>Badges couldn&apos;t be loaded. Try again in a moment.</p>;
  }
  if (list.categories.length === 0) {
    return <p className="text-text-muted">There are no badges yet.</p>;
  }
  return <BadgeCatalog list={list} />;
}
