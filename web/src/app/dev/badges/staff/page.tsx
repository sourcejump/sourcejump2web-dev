// Badges staff tools mockup (development only): the badge editor in two layouts, categories, map sets, bulk
// awards, retiring, and the player and map Manage sections, on made-up data, for the lead to try before slice 3
// is built (docs/plans/badges.md).
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Page } from "@/ui/Page";
import { StaffMockup } from "./StaffMockup";

export const metadata: Metadata = {
  title: "Badges staff mockup",
  robots: { index: false },
};

export default function BadgesStaffMockupPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Page className="gap-12">
      <StaffMockup />
    </Page>
  );
}
