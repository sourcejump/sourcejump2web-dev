// The staff area: its sections beside each page. Kept out of search engines.
import type { Metadata } from "next";
import { StaffSidebar } from "@/features/staff/StaffSidebar";
import { StaffWorkspace } from "@/features/staff/StaffWorkspace";

export const metadata: Metadata = {
  title: { default: "Staff", template: "%s · Staff · SourceJump" },
  robots: { index: false, follow: false },
};

export default function StaffLayout({ children }: LayoutProps<"/staff">) {
  return (
    <StaffWorkspace navigation={<StaffSidebar />}>{children}</StaffWorkspace>
  );
}
