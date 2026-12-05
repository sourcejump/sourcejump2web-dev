// The staff area's first page: the staff log, newest first.
import type { Metadata } from "next";
import { StaffLogsPage } from "@/features/staff/StaffLogList";

export const metadata: Metadata = { title: "Logs" };

export default function StaffPage({ searchParams }: PageProps<"/staff">) {
  return <StaffLogsPage searchParams={searchParams} />;
}
