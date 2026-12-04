import { MapPinCheck, Trophy } from "lucide-react";
import type { Schemas } from "@/api/client";
import { classNames } from "@/ui/classNames";

export function ProfileBadges({
  profile,
}: {
  profile: Schemas["PlayerProfile"];
}) {
  const badges = [
    {
      earned: profile.all_styles.world_records > 0,
      label: "World record holder",
      icon: Trophy,
      className: "border-warning/35 bg-warning-soft text-warning",
    },
    {
      earned:
        profile.map_count > 0 &&
        profile.all_styles.completed_maps >= profile.map_count,
      label: "All maps completed",
      icon: MapPinCheck,
      className: "border-success/35 bg-success-soft text-success",
    },
  ].filter(({ earned }) => earned);
  if (badges.length === 0) return null;

  return (
    <ul aria-label="Profile badges" className="mt-2 flex flex-wrap gap-1.5">
      {badges.map(({ label, icon: Icon, className }) => (
        <li
          key={label}
          className={classNames(
            "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-semibold",
            className,
          )}
        >
          <Icon aria-hidden className="size-3" />
          {label}
        </li>
      ))}
    </ul>
  );
}
