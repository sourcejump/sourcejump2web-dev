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
import { dropdownPanel, dropdownTrigger } from "./controlStyles";

/**
 * Built on the popover attribute, so the browser handles opening, closing on Escape or an outside
 * click, and stacking above everything else. This component adds keyboard movement between items.
 */
export function Menu({
  trigger,
  label,
  align = "start",
  triggerClassName = "border-border inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm",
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
          "leading-none font-medium",
          dropdownTrigger,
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
          dropdownPanel,
          "motion-pop m-0 mt-1 max-h-[min(28rem,70vh)] overflow-y-auto overscroll-contain p-1",
          compact ? "min-w-max" : "min-w-48",
          matchTriggerWidth && "max-sm:min-w-[anchor-size(width)]",
        )}
      >
        {children}
      </div>
    </>
  );
}

const itemClasses = classNames(
  "text-text-muted my-0.5 flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-left outline-none [&_svg]:size-4",
  "hover:bg-text/5 hover:text-text focus-visible:bg-text/5 focus-visible:text-text focus-visible:ring-1 focus-visible:ring-border-strong focus-visible:ring-inset",
  "aria-checked:bg-text/10 aria-checked:font-semibold aria-checked:text-text aria-checked:hover:bg-text/10 aria-checked:focus-visible:bg-text/10",
  "aria-[current=page]:bg-text/10 aria-[current=page]:font-semibold aria-[current=page]:text-text aria-[current=page]:hover:bg-text/10 aria-[current=page]:focus-visible:bg-text/10",
);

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
