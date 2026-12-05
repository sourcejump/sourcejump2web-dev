// Staff: server API keys.
import type { Metadata } from "next";
import { StaffKeysPage as KeysPage } from "@/features/staff/keys/KeyList";

export const metadata: Metadata = { title: "API keys" };

export default function StaffKeysPage() {
  return <KeysPage />;
}
