"use client";

import { usePathname } from "next/navigation";
import { useEffect, useId, useRef } from "react";
import { classNames } from "./classNames";
import { tooltipDelay, tooltipSurface } from "./controlStyles";

function targetFor(node: EventTarget | null) {
  return node instanceof Element
    ? node.closest<HTMLElement | SVGElement>("[data-tooltip]")
    : null;
}

export function SiteTooltips() {
  const id = useId();
  const pathname = usePathname();
  const tip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const popup = tip.current;
    if (!popup) return;
    let active: HTMLElement | SVGElement | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function hide() {
      clearTimeout(timer);
      if (!active) return;
      if (popup?.matches(":popover-open")) popup.hidePopover();
      const describedBy = active
        .getAttribute("aria-describedby")
        ?.split(/\s+/)
        .filter((value) => value !== id)
        .join(" ");
      if (describedBy) active.setAttribute("aria-describedby", describedBy);
      else active.removeAttribute("aria-describedby");
      active = undefined;
    }

    function show(target: HTMLElement | SVGElement) {
      const text = target.dataset.tooltip;
      if (!popup || !text || !target.isConnected || active === target) return;
      hide();
      active = target;
      const describedBy = target.getAttribute("aria-describedby");
      target.setAttribute(
        "aria-describedby",
        [describedBy, id].filter(Boolean).join(" "),
      );
      popup.textContent = text;
      popup.showPopover();
      const box = target.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = popup;
      const gap = 6;
      const right = target.dataset.tooltipSide === "right";
      const left = right ? box.right + gap : box.left + (box.width - width) / 2;
      const above = box.top - height - gap;
      const top = right
        ? box.top + (box.height - height) / 2
        : above >= gap
          ? above
          : box.bottom + gap;
      popup.style.left = `${Math.max(gap, Math.min(left, window.innerWidth - width - gap))}px`;
      popup.style.top = `${Math.max(gap, Math.min(top, window.innerHeight - height - gap))}px`;
    }

    function onPointerOver(event: PointerEvent) {
      if (event.pointerType === "touch") return;
      const target = targetFor(event.target);
      if (target === targetFor(event.relatedTarget)) return;
      hide();
      if (target) timer = setTimeout(() => show(target), tooltipDelay);
    }

    function onPointerOut(event: PointerEvent) {
      const target = targetFor(event.target);
      if (target && target !== targetFor(event.relatedTarget)) hide();
    }

    function onFocusIn(event: FocusEvent) {
      const target = targetFor(event.target);
      hide();
      if (target) timer = setTimeout(() => show(target), tooltipDelay);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") hide();
    }

    document.addEventListener("pointerover", onPointerOver);
    document.addEventListener("pointerout", onPointerOut);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", hide);
    document.addEventListener("click", hide);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      document.removeEventListener("pointerover", onPointerOver);
      document.removeEventListener("pointerout", onPointerOut);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("click", hide);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
      hide();
    };
  }, [id, pathname]);

  return (
    <div
      ref={tip}
      id={id}
      role="tooltip"
      popover="manual"
      className={classNames(
        tooltipSurface,
        "motion-safe:motion-tooltip pointer-events-none fixed inset-auto m-0 max-w-64 text-left font-normal wrap-anywhere",
      )}
    />
  );
}
