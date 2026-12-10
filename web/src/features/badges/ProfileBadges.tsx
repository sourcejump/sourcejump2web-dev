"use client";
// The badges row under a player's name on their profile banner, in the owner's order (lead, 2026-12-07). Clicking a badge opens its dialog,
// which shows how this player earned it beside the viewer's own progress. The owner arranges the row in place:
// drag a badge (mouse or touch), or focus one and move it with the arrow keys; the others slide aside. Done
// saves the order.
import { ArrowLeftRight } from "lucide-react";
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { api, failureMessage, type Schemas } from "@/api/client";
import { Button } from "@/ui/Button";
import { classNames } from "@/ui/classNames";
import { Tooltip } from "@/ui/Tooltip";
import { BadgeLink } from "./BadgeLink";
import { BadgePicture } from "./BadgePicture";

type Badge = Schemas["ProfileBadge"];

export function ProfileBadges({
  steamid64,
  badges,
  owner,
}: {
  steamid64: string;
  badges: Badge[];
  /** The signed-in player is looking at their own profile. */
  owner: boolean;
}) {
  const [order, setOrder] = useState(() => badges.map((b) => b.id));
  const [saved, setSaved] = useState(order);
  const [arranging, setArranging] = useState(false);
  const [dragged, setDragged] = useState<number>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const slide = useSlide(order);
  const listRef = useRef<HTMLUListElement>(null);
  const byId = new Map(badges.map((b) => [b.id, b]));
  const shown = order.flatMap((id) => byId.get(id) ?? []);

  function move(id: number, to: number) {
    const next = order.filter((other) => other !== id);
    next.splice(Math.max(0, Math.min(to, next.length)), 0, id);
    if (next.join() === order.join()) return;
    slide.measure();
    setOrder(next);
  }

  function onKeyDown(event: KeyboardEvent, id: number, index: number) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[
      event.key
    ];
    if (step === undefined) return;
    event.preventDefault();
    move(id, index + step);
    // Keep focus on the badge that moved: React keeps its element, which only needs a nudge after drawing.
    const target = event.currentTarget as HTMLElement;
    requestAnimationFrame(() => target.focus());
  }

  // Pointer events rather than HTML drag and drop, so touch screens drag too. The badge under the pointer
  // makes room as the dragged one passes over it.
  function onPointerMove(event: PointerEvent) {
    if (dragged === undefined) return;
    const over = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-badge]");
    const target = Number(over?.dataset.badge);
    if (!over || !target || target === dragged) return;
    // Still sliding aside: moving again now would swap it straight back under the pointer.
    if (over.getAnimations().length > 0) return;
    move(dragged, order.indexOf(target));
  }

  async function done() {
    if (order.join() === saved.join()) {
      setArranging(false);
      return;
    }
    setSaving(true);
    setError(undefined);
    const result = await api
      .PUT("/v1/me/badges/order", { body: { badge_ids: order } })
      .catch(() => undefined);
    setSaving(false);
    if (result?.response.ok) {
      setSaved(order);
      setArranging(false);
    } else {
      setError(
        failureMessage(
          result?.error,
          "The order couldn't be saved. Try again in a moment.",
        ),
      );
    }
  }

  function cancel() {
    slide.measure();
    setOrder(saved);
    setArranging(false);
    setError(undefined);
  }

  const list = (
    <ul
      ref={listRef}
      className="flex flex-wrap gap-1"
      aria-label={arranging ? "Badges, in your order" : undefined}
      onPointerMove={onPointerMove}
      onPointerUp={() => setDragged(undefined)}
      onPointerCancel={() => setDragged(undefined)}
    >
      {shown.map((badge, index) => (
        <li
          key={badge.id}
          className="motion-enter"
          style={{ "--motion-delay": `${index * 40}ms` } as CSSProperties}
        >
          {arranging ? (
            <button
              ref={slide.register(badge.id)}
              type="button"
              data-badge={badge.id}
              aria-label={`${badge.name}, ${index + 1} of ${shown.length}`}
              onKeyDown={(event) => onKeyDown(event, badge.id, index)}
              onPointerDown={(event) => {
                // Captured by the list, so moves keep arriving while the pointer is over other badges.
                listRef.current?.setPointerCapture(event.pointerId);
                setDragged(badge.id);
              }}
              className={classNames(
                "border-border-strong bg-surface focus-visible:outline-accent block cursor-grab touch-none rounded-md border border-dashed p-0.5 focus-visible:outline-2 active:cursor-grabbing",
                dragged === badge.id && "opacity-50",
              )}
            >
              <BadgePicture
                art={badge.art}
                className="pointer-events-none size-9"
              />
            </button>
          ) : (
            <Tooltip content={badge.name}>
              <BadgeLink
                id={badge.id}
                holder={steamid64}
                label={badge.name}
                className="focus-visible:outline-accent block rounded-md border border-transparent p-0.5 transition-transform hover:-translate-y-0.5 focus-visible:outline-2"
              >
                <span ref={slide.register(badge.id)} className="block">
                  <BadgePicture art={badge.art} className="size-9" />
                </span>
              </BadgeLink>
            </Tooltip>
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <section aria-label="Badges" className="mt-2 flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {list}
        {arranging ? (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="xs" onClick={cancel}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="xs"
              onClick={done}
              disabled={saving}
            >
              Done
            </Button>
          </div>
        ) : (
          owner &&
          shown.length > 1 && (
            <Tooltip content="Arrange badges">
              <Button
                variant="ghost"
                size="xs"
                aria-label="Arrange badges"
                onClick={() => setArranging(true)}
              >
                <ArrowLeftRight aria-hidden />
              </Button>
            </Tooltip>
          )
        )}
      </div>
      {arranging && (
        <p className="text-text/80 motion-enter text-xs">
          Drag badges into the order you want, or focus one and use the arrow
          keys. The first ones show first.
        </p>
      )}
      {error && <p className="text-danger text-xs">{error}</p>}
    </section>
  );
}

/**
 * Slides badges from where they were to where a reorder put them, so a move reads as one badge making room
 * rather than a jump. Call `measure` just before changing the order; the slide runs once it's drawn.
 */
function useSlide(order: number[]) {
  const elements = useRef(new Map<number, HTMLElement>());
  const before = useRef<Map<number, DOMRect>>(undefined);

  useLayoutEffect(() => {
    const from = before.current;
    before.current = undefined;
    if (!from || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    // The design system's own easing and duration (`tokens.css`), which the Web Animations API can't read as
    // variables.
    const tokens = getComputedStyle(document.documentElement);
    const easing = tokens.getPropertyValue("--ease-out").trim() || "ease-out";
    const duration =
      parseFloat(tokens.getPropertyValue("--duration-base")) || 200;
    for (const [id, element] of elements.current) {
      const was = from.get(id);
      if (!was) continue;
      const now = element.getBoundingClientRect();
      const dx = was.left - now.left;
      const dy = was.top - now.top;
      if (dx === 0 && dy === 0) continue;
      element.animate(
        [{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }],
        { duration, easing },
      );
    }
  }, [order]);

  return {
    measure() {
      before.current = new Map(
        [...elements.current].map(([id, el]) => [
          id,
          el.getBoundingClientRect(),
        ]),
      );
    },
    register: (id: number) => (element: HTMLElement | null) => {
      if (element) elements.current.set(id, element);
      else elements.current.delete(id);
    },
  };
}
