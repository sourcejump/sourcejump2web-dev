"use client";
// A button that opens a list of actions or links, e.g. the account menu. Follows the WAI-ARIA menu button pattern.
import {
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  type ToggleEvent,
  useId,
  useRef,
} from "react";
import { Link } from "./Link";
import { anchoredStyle, anchorStyle } from "./anchor";
import { classNames } from "./classNames";

/**
 * Built on the popover attribute, so the browser handles opening, closing on Escape or an outside
 * click, and stacking above everything else. This component adds keyboard movement between items.
 */
export function Menu({
  trigger,
  label,
  align = "start",
  triggerClassName,
  matchTriggerWidth = false,
  compact = false,
  children,
}: {
  trigger: ReactNode;
  /** Names the trigger when its content is only an icon or avatar. */
  label?: string;
  align?: "start" | "end";
  triggerClassName?: string;
  /** On a phone, opens at least as wide as the trigger, for a trigger that spans the screen (ChoiceMenu). */
  matchTriggerWidth?: boolean;
  /** Fit short option lists to their contents. */
  compact?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const items = () =>
    Array.from(
      menu.current?.querySelectorAll<HTMLElement>(
        '[role="menuitem"], [role="menuitemradio"]',
      ) ?? [],
    );

  function onToggle(event: ToggleEvent<HTMLDivElement>) {
    if (event.newState === "open") items()[0]?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const all = items();
    const index = all.indexOf(document.activeElement as HTMLElement);
    const next = {
      ArrowDown: index + 1,
      ArrowUp: index - 1,
      Home: 0,
      End: all.length - 1,
    }[event.key];
    if (event.key === "Tab") menu.current?.hidePopover();
    if (next === undefined) return;
    event.preventDefault();
    all[(next + all.length) % all.length]?.focus();
  }

  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-haspopup="menu"
        aria-label={label}
        style={anchorStyle(id)}
        className={classNames(
          triggerClassName,
          "bg-surface hover:bg-surface-hover leading-none font-medium transition-colors duration-(--duration-base)",
        )}
      >
        {trigger}
      </button>
      <div
        ref={menu}
        id={id}
        role="menu"
        popover="auto"
        style={anchoredStyle(
          id,
          align === "end" ? "bottom span-left" : "bottom span-right",
        )}
        onToggle={onToggle}
        onKeyDown={onKeyDown}
        // Links navigate without a page load, so the menu closes itself after any choice.
        onClick={(event) => {
          if (
            (event.target as HTMLElement).closest(
              '[role="menuitem"], [role="menuitemradio"]',
            )
          )
            menu.current?.hidePopover();
        }}
        // A long list (the Maps page's sorts) scrolls inside the menu rather than running off a short screen.
        className={classNames(
          "border-border bg-surface-raised text-text shadow-popover motion-pop m-0 mt-2 max-h-[min(28rem,70vh)] overflow-y-auto overscroll-contain rounded-xl border p-1.5 text-sm",
          compact ? "min-w-max" : "min-w-48",
          matchTriggerWidth && "max-sm:min-w-[anchor-size(width)]",
        )}
      >
        {children}
      </div>
    </>
  );
}

const itemClasses =
  "my-0.5 flex h-9 w-full items-center gap-2 rounded-md px-3 text-left text-text-muted outline-none hover:bg-surface-overlay hover:text-text focus-visible:bg-surface-overlay focus-visible:text-text aria-checked:bg-text/8 aria-checked:font-semibold aria-checked:text-text aria-checked:hover:bg-text/8 aria-checked:focus-visible:bg-text/8 [&_svg]:size-4 [&_svg]:text-text-muted";

export function MenuItem({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      className={classNames(itemClasses, className)}
      {...props}
    />
  );
}

export function MenuLink({ className, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link
      role="menuitem"
      tabIndex={-1}
      className={classNames(itemClasses, className)}
      {...props}
    />
  );
}

export function MenuSeparator() {
  return <div role="separator" className="bg-border-strong my-1 h-px" />;
}
