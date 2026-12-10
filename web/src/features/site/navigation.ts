// The site's main sections, shown in the header. Each section's page arrives with its roadmap slice. Community
// posts (`/community`) are left out of the header for now (lead, 2026-10-28); the pages and API remain.
import {
  Activity,
  Award,
  CircleHelp,
  Map,
  Server,
  Trophy,
  Users,
} from "lucide-react";

export const sections = [
  { href: "/leaderboards", label: "Leaderboards", Icon: Trophy },
  { href: "/maps", label: "Maps", Icon: Map },
  { href: "/players", label: "Players", Icon: Users },
  { href: "/badges", label: "Badges", Icon: Award },
  { href: "/activity", label: "Activity", Icon: Activity },
  { href: "/servers", label: "Servers", Icon: Server },
  { href: "/help", label: "Help", Icon: CircleHelp },
] as const;

/** A section is current on its own page and on every page below it. */
export function isCurrent(href: string, pathname: string | null): boolean {
  if (pathname === null) return false;
  return href === "/"
    ? pathname === "/"
    : pathname === href || pathname.startsWith(`${href}/`);
}
