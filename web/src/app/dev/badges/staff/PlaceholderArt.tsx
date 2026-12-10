// A badge's placeholder picture until the art script draws the real one (slice 5): an icon in a plain frame.
import {
  Award,
  Flag,
  Layers,
  type LucideIcon,
  Map,
  Rocket,
  Star,
  Timer,
  Trophy,
} from "lucide-react";
import { classNames } from "@/ui/classNames";
import type { Placeholder } from "./mockStaff";

export const placeholderIcons: Record<Placeholder, LucideIcon> = {
  map: Map,
  trophy: Trophy,
  timer: Timer,
  layers: Layers,
  flag: Flag,
  star: Star,
  award: Award,
  rocket: Rocket,
};

export function PlaceholderArt({
  placeholder,
  faded = false,
  className,
}: {
  placeholder: Placeholder;
  faded?: boolean;
  className?: string;
}) {
  const Icon = placeholderIcons[placeholder];
  return (
    <span
      aria-hidden
      className={classNames(
        "border-accent/50 bg-surface-raised text-accent inline-flex shrink-0 items-center justify-center rounded-md border",
        faded && "opacity-40 grayscale",
        className,
      )}
    >
      <Icon className="size-1/2" />
    </span>
  );
}
