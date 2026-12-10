"use client";
// A link that opens a badge's dialog in place. Its address is the same page with `?badge=`, for new tabs.
import { usePathname } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import { badgeHref, openBadge } from "./badgeDialog";

export function BadgeLink({
  id,
  holder,
  label,
  className,
  children,
}: {
  id: number;
  /** The player whose profile this is, so the dialog shows how they earned it. */
  holder?: string;
  /** The badge's name, for screen readers when the link holds only its picture. */
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  const path = usePathname();
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    // Modified clicks keep the browser's meaning: a new tab or window.
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    event.preventDefault();
    openBadge(id, holder);
  }
  return (
    <a
      href={badgeHref(id, path, holder)}
      onClick={onClick}
      aria-label={label}
      className={className}
    >
      {children}
    </a>
  );
}
