"use client";
// Collapses the side panel to its icons and back (see railState). Sits on the panel's right border.
import { ChevronLeft } from "lucide-react";
import { useEffect, useRef } from "react";
import { RAIL_KEY } from "./railState";

function toggle(event: React.MouseEvent<HTMLButtonElement>) {
  const root = document.documentElement;
  const collapsed = root.dataset.rail !== "collapsed";
  if (collapsed) root.dataset.rail = "collapsed";
  else delete root.dataset.rail;
  event.currentTarget.setAttribute("aria-expanded", String(!collapsed));
  try {
    localStorage.setItem(RAIL_KEY, collapsed ? "collapsed" : "open");
  } catch {}
}

export function RailToggle() {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    button.current?.setAttribute(
      "aria-expanded",
      String(document.documentElement.dataset.rail !== "collapsed"),
    );
  }, []);

  return (
    <button
      ref={button}
      type="button"
      aria-expanded
      onClick={toggle}
      aria-label="Toggle side panel"
      aria-controls="side-rail"
      data-tooltip="Toggle side panel"
      className="border-border bg-bg text-text-subtle hover:border-border-strong hover:bg-surface hover:text-text focus-visible:ring-accent absolute top-10 -right-3 z-10 flex size-6 -translate-y-1/2 items-center justify-center rounded-full border shadow-sm transition-colors duration-(--duration-fast) focus-visible:ring-2 focus-visible:outline-none"
    >
      <ChevronLeft
        aria-hidden
        className="rail-collapsed:rotate-180 size-3.5 transition-transform duration-(--duration-fast)"
      />
    </button>
  );
}
