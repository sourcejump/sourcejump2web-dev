// The badges page's Activity view: badges earned lately, site-wide. Read at request time.
import { connection } from "next/server";
import { api } from "@/api/client";
import { BadgeActivityList } from "./BadgeActivityList";

export async function BadgeActivity() {
  await connection();
  const first = await api
    .GET("/v1/badges/activity")
    .then((result) => result.data)
    .catch(() => undefined);
  if (!first) {
    return (
      <p>Badge activity couldn&apos;t be loaded. Try again in a moment.</p>
    );
  }
  return <BadgeActivityList first={first} />;
}
