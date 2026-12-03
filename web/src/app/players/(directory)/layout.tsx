import type { ReactNode } from "react";
import { DailyTotals } from "@/features/dailyTotals/DailyTotals";
import { Page } from "@/ui/Page";

export default function PlayerDirectoryLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Page
      width="fill"
      className="mx-auto max-w-272 gap-3 px-4 py-5 lg:px-6 lg:py-6"
    >
      <h1 className="sr-only">Players</h1>
      <DailyTotals kind="players" />
      {children}
    </Page>
  );
}
