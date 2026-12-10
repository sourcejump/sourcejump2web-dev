"use client";
// The top of the badges pages: the Badges / Collectors / Activity views, and Manage for staff who hold
// manage_badges (lead, 2026-12-09). It sits in the layout, so switching views keeps it in place, as on map
// and player pages.
import { useHeldPrivilege } from "@/features/staff/useHeldPrivilege";
import { PathTabs } from "@/ui/PathTabs";

export function BadgesHeader() {
  const manager = useHeldPrivilege("manage_badges");
  return (
    <PathTabs
      label="View"
      className="self-end"
      tabs={[
        { href: "/badges", label: "Badges" },
        { href: "/badges/collectors", label: "Collectors" },
        { href: "/badges/activity", label: "Activity" },
        ...(manager ? [{ href: "/badges/manage", label: "Manage" }] : []),
      ]}
    />
  );
}
