"use client";
// A short hint shown on hover or keyboard focus, e.g. the exact date behind "3 days ago".
import {
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  useEffect,
  useId,
  useRef,
} from "react";
import { anchoredStyle, anchorStyle } from "./anchor";
import { classNames } from "./classNames";
import { tooltipDelay, tooltipSurface } from "./controlStyles";

/**
 * The tip is a popover in the top layer, so tables and other scroll containers can't clip it.
 * `children` must be one element that can take focus (a button or link) so keyboard users get it too.
 */
export function Tooltip({
  content,
  children,
  className,
  style,
}: {
  content: ReactNode;
  children: ReactElement;
  /** Placement of the wrapper around the child, such as its share of a bar. */
  className?: string;
  style?: CSSProperties;
}) {
  const id = useId();
  const tip = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Links the child to the tip in the DOM rather than with cloneElement: an element a server component
  // sends after awaiting data can arrive here as a lazy reference (seen in development), and cloning one
  // loses its type.
  useEffect(() => {
    const trigger = anchor.current?.firstElementChild;
    const describedBy = trigger?.getAttribute("aria-describedby");
    trigger?.setAttribute(
      "aria-describedby",
      [describedBy, id].filter(Boolean).join(" "),
    );
    return () => {
      clearTimeout(timer.current);
      if (describedBy) trigger?.setAttribute("aria-describedby", describedBy);
      else trigger?.removeAttribute("aria-describedby");
    };
  }, [id]);
  const show = () => {
    clearTimeout(timer.current);
    if (tip.current?.matches(":popover-open") === false)
      tip.current.showPopover();
  };
  const hide = () => {
    clearTimeout(timer.current);
    if (tip.current?.matches(":popover-open")) tip.current.hidePopover();
  };
  const schedule = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(show, tooltipDelay);
  };

  return (
    <>
      <span
        ref={anchor}
        style={{ ...style, ...anchorStyle(id) }}
        className={classNames("inline-flex", className)}
        onPointerEnter={(event) => {
          if (event.pointerType !== "touch") schedule();
        }}
        onPointerLeave={hide}
        onFocus={schedule}
        onBlur={hide}
        onKeyDown={(event) => {
          if (event.key === "Escape" && tip.current?.matches(":popover-open")) {
            event.stopPropagation();
            hide();
          }
        }}
      >
        {children}
      </span>
      <div
        ref={tip}
        id={id}
        role="tooltip"
        popover="manual"
        style={anchoredStyle(id, "top")}
        // The tip sits beside its anchor in the DOM, so it inherits text styles from wherever it's used (a
        // table cell's nowrap, a badge row's capitals); reset them so it always reads as wrapped plain text.
        className={classNames(
          tooltipSurface,
          "motion-safe:motion-tooltip pointer-events-none m-0 my-1.5 max-w-64 text-left font-normal tracking-normal whitespace-normal normal-case",
        )}
      >
        {content}
      </div>
    </>
  );
}
