// A mock badge's picture through the site's own `BadgePicture` (shine and all), faded for badges the viewer
// doesn't have, and the thin bar that shows progress towards one.
import { BadgePicture } from "@/features/badges/BadgePicture";
import { ProgressBar as UiProgressBar } from "@/ui/ProgressBar";
import { drawnArt, type MockBadge } from "./mockBadges";

export function BadgeArt({
  badge,
  faded = false,
  className,
}: {
  badge: MockBadge;
  faded?: boolean;
  className?: string;
}) {
  return (
    <BadgePicture
      art={drawnArt(badge.id)}
      faded={faded}
      className={className}
    />
  );
}

export function ProgressBar({
  done,
  total,
  className,
}: {
  done: number;
  total: number;
  className?: string;
}) {
  return (
    <UiProgressBar
      done={done}
      total={total}
      label="Progress"
      className={className}
    />
  );
}

const months = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** "21 Nov 2026", the same on the server and in every browser. */
export function formatDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${Number(day)} ${months[Number(month) - 1]} ${year}`;
}
