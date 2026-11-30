// A server's state as a small square: lit green with players on, grey when empty, an outline when offline.
import { classNames } from "@/ui/classNames";

export function OnlineSquare({
  players,
  online = true,
}: {
  players: number;
  online?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={classNames(
        "inline-block size-2 shrink-0",
        !online
          ? "border-text-subtle border"
          : players > 0
            ? "bg-success"
            : "bg-text-subtle",
      )}
    />
  );
}
