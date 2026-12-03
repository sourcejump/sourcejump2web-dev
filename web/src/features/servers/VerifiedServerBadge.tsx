import { Badge, Check } from "lucide-react";

export function VerifiedServerBadge() {
  return (
    <span
      role="img"
      aria-label="Verified by SourceJump"
      data-tooltip="Verified by SourceJump"
      className="pointer-events-auto grid size-4.5 shrink-0 place-items-center"
    >
      <Badge
        aria-hidden
        className="text-accent fill-accent col-start-1 row-start-1 size-full"
      />
      <Check
        aria-hidden
        className="col-start-1 row-start-1 size-2.5 text-white"
        strokeWidth={3}
      />
    </span>
  );
}
