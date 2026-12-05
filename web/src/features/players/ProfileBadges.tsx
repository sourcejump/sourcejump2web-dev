import { Award, Medal, Star, Trophy } from "lucide-react";
import type { Schemas } from "@/api/client";
import { Badge } from "@/ui/Badge";

export const profileBadgeIcons = {
  badge: Award,
  star: Star,
  medal: Medal,
  trophy: Trophy,
} satisfies Record<Schemas["BadgeIcon"], typeof Award>;

export function ProfileBadges({
  badges,
}: {
  badges: Schemas["ProfileBadge"][];
}) {
  if (badges.length === 0) return null;
  return (
    <section
      aria-label="Profile badges"
      className="border-border flex flex-wrap items-center gap-2 border-t px-4 py-3 sm:px-5"
    >
      <ul className="flex flex-wrap items-center gap-2">
        {badges.map((badge) => {
          const Icon = profileBadgeIcons[badge.icon];
          return (
            <li key={badge.id} className="max-w-full min-w-0">
              <Badge
                tone={
                  badge.icon === "medal" || badge.icon === "trophy"
                    ? "warning"
                    : "accent"
                }
                className="inline-flex h-auto min-h-5 max-w-full items-center gap-1.5 tracking-normal normal-case"
              >
                <Icon aria-hidden className="size-3.5 shrink-0" />
                <span className="min-w-0 wrap-anywhere whitespace-normal">
                  {badge.title}
                </span>
              </Badge>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
