// The badges page's Collectors view: players by badges earned by runs.
import type { Metadata } from "next";
import { Collectors } from "@/features/badges/Collectors";
import { PageView } from "@/ui/Page";

export const metadata: Metadata = {
  title: "Badge collectors",
  description: "Players with the most badges earned by runs on SourceJump.",
};

export default function BadgeCollectorsPage() {
  return (
    <PageView>
      <Collectors />
    </PageView>
  );
}
