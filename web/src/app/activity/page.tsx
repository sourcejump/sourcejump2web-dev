import type { Metadata } from "next";
import { RecentRuns } from "@/features/activity/RecentRuns";

export const metadata: Metadata = {
  title: "Activity",
  description: "The latest runs and world records.",
};

export default function ActivityPage({ searchParams }: PageProps<"/activity">) {
  return searchParams.then(({ style, track, tier, show, page }) => (
    <RecentRuns
      params={{
        style: typeof style === "string" ? style : undefined,
        track: typeof track === "string" ? track : undefined,
        tier: typeof tier === "string" ? tier : undefined,
        show: typeof show === "string" ? show : undefined,
        page: typeof page === "string" ? page : undefined,
      }}
    />
  ));
}
