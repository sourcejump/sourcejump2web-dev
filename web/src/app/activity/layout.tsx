import type { ReactNode } from "react";
import { DailyTotals } from "@/features/dailyTotals/DailyTotals";
import { Page } from "@/ui/Page";

export default function ActivityLayout({ children }: { children: ReactNode }) {
  return (
    <Page
      width="fill"
      className="mx-auto max-w-5xl gap-3 px-4 py-5 lg:px-6 lg:py-6"
    >
      <h1 className="sr-only">Activity</h1>
      <DailyTotals kind="runs" />
      {children}
    </Page>
  );
}
