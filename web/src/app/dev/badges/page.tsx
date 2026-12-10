// Badges mockup (development only): frame directions, the profile row, the badge dialog and the badges page,
// on made-up data, for the lead to try before slice 1 (docs/plans/badges.md).
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Page } from "@/ui/Page";
import { BadgesMockup } from "./BadgesMockup";

export const metadata: Metadata = {
  title: "Badges mockup",
  robots: { index: false },
};

export default function BadgesMockupPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Page className="gap-12">
      <BadgesMockup />
    </Page>
  );
}
