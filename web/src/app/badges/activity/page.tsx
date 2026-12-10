// The badges page's Activity view: badges earned lately, site-wide.
import type { Metadata } from "next";
import { BadgeActivity } from "@/features/badges/BadgeActivity";
import { PageView } from "@/ui/Page";

export const metadata: Metadata = {
  title: "Badge activity",
  description: "Badges players earned lately on SourceJump.",
};

export default function BadgeActivityPage() {
  return (
    <PageView>
      <BadgeActivity />
    </PageView>
  );
}
