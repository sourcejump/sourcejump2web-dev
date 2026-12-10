// The badges page: every badge, by category.
import type { Metadata } from "next";
import { BadgeList } from "@/features/badges/BadgeList";
import { PageView } from "@/ui/Page";

export const metadata: Metadata = {
  title: "Badges",
  description: "Badges players earn on SourceJump, and what earns each one.",
};

export default function BadgesPage() {
  return (
    <PageView>
      <BadgeList />
    </PageView>
  );
}
