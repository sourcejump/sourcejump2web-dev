// The badges page's Manage view, for staff with manage_badges. Kept out of search engines, as the staff area is.
import type { Metadata } from "next";
import { ManageBadges } from "@/features/staff/badges/ManageBadges";
import { PageView } from "@/ui/Page";

export const metadata: Metadata = {
  title: "Manage badges",
  robots: { index: false, follow: false },
};

export default function ManageBadgesPage() {
  return (
    <PageView>
      <ManageBadges />
    </PageView>
  );
}
