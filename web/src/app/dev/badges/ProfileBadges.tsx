"use client";
// The badges row on a profile, in the owner's order. The owner arranges it in place: drag a badge, or focus one
// and move it with the arrow keys; the others slide aside to make room. The real one saves the order when they
// press Done. Visitors see the same row without the Arrange button.
import { ArrowLeftRight } from "lucide-react";
import {
  type CSSProperties,
  type KeyboardEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Avatar } from "@/ui/Avatar";
import { Button } from "@/ui/Button";
import { Label } from "@/ui/Card";
import { classNames } from "@/ui/classNames";
import { Flag } from "@/ui/Flag";
import { Tooltip } from "@/ui/Tooltip";
import { BadgeArt } from "./BadgeArt";
import type { MockBadge } from "./mockBadges";

export function ProfileBadges({
  name,
  owner,
  badges,
  order,
  onOrderChange,
  onOpen,
  onShowAll,
}: {
  name: string;
  /** The signed-in player is looking at their own profile. */
  owner: boolean;
  badges: MockBadge[];
  order: string[];
  onOrderChange: (order: string[]) => void;
  onOpen: (id: string) => void;
  onShowAll: () => void;
}) {
  const [arranging, setArranging] = useState(false);
  const [dragged, setDragged] = useState<string>();
  const byId = new Map(badges.map((b) => [b.id, b]));
  const shown = order.flatMap((id) => byId.get(id) ?? []);
  const slide = useSlide(order);

  function move(id: string, to: number) {
    const next = order.filter((other) => other !== id);
    next.splice(Math.max(0, Math.min(to, next.length)), 0, id);
    if (next.join() === order.join()) return;
    slide.measure();
    onOrderChange(next);
  }

  function onKeyDown(event: KeyboardEvent, id: string, index: number) {
    if (!arranging) return;
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    move(id, index + step);
    // Keep focus on the badge that moved; React keeps the element, so it only needs a nudge after render.
    const target = event.currentTarget as HTMLElement;
    requestAnimationFrame(() => target.focus());
  }

  return (
    <section className="flex flex-col gap-6">
      {/* A stand-in for the real profile header, for context. */}
      <header className="flex items-center gap-5">
        <Avatar name={name} size="xl" />
        <div className="flex items-center gap-3">
          <h2 className="text-3xl font-bold">{name}</h2>
          <Flag code="SE" size="lg" />
        </div>
      </header>

      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <Label>Badges</Label>
          <span className="text-text-subtle text-xs tabular-nums">
            {shown.length}
          </span>
          <div className="ml-auto flex items-center gap-2">
            {!arranging && (
              <Button variant="ghost" size="sm" onClick={onShowAll}>
                All badges
              </Button>
            )}
            {owner && (
              <Button
                variant={arranging ? "primary" : "ghost"}
                size="sm"
                onClick={() => setArranging(!arranging)}
              >
                {arranging ? (
                  "Done"
                ) : (
                  <>
                    <ArrowLeftRight />
                    Arrange
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
        {arranging && (
          <p className="text-text-muted motion-enter text-sm">
            Drag badges into the order you want, or focus one and use the arrow
            keys. The first ones show first everywhere your badges appear.
          </p>
        )}
        <ul className="flex flex-wrap gap-3">
          {shown.map((badge, index) => {
            const button = (
              <button
                ref={slide.register(badge.id)}
                type="button"
                aria-label={
                  arranging
                    ? `${badge.name}, ${index + 1} of ${shown.length}`
                    : badge.name
                }
                draggable={arranging}
                onClick={() => !arranging && onOpen(badge.id)}
                onKeyDown={(event) => onKeyDown(event, badge.id, index)}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "move";
                  setDragged(badge.id);
                }}
                onDragOver={(event) => {
                  if (!dragged || dragged === badge.id) return;
                  event.preventDefault();
                  // Still sliding aside: moving again now would swap it straight back under the pointer.
                  if (event.currentTarget.getAnimations().length > 0) return;
                  move(dragged, index);
                }}
                onDragEnd={() => setDragged(undefined)}
                className={classNames(
                  "focus-visible:outline-accent block rounded-md p-1 transition-transform focus-visible:outline-2",
                  arranging
                    ? "border-border-strong bg-surface cursor-grab border border-dashed active:cursor-grabbing"
                    : "border border-transparent hover:-translate-y-0.5",
                  dragged === badge.id && "opacity-40",
                )}
              >
                <BadgeArt badge={badge} className="size-14" />
              </button>
            );
            return (
              <li
                key={badge.id}
                className="motion-enter"
                style={{ "--motion-delay": `${index * 40}ms` } as CSSProperties}
              >
                {arranging ? (
                  button
                ) : (
                  <Tooltip content={badge.name}>{button}</Tooltip>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/**
 * Slides badges from where they were to where a reorder put them, so a move reads as one badge making room
 * rather than a jump. `measure` just before changing the order; the slide runs once the new order is drawn.
 */
function useSlide(order: string[]) {
  const elements = useRef(new Map<string, HTMLElement>());
  const before = useRef<Map<string, DOMRect>>(undefined);

  useLayoutEffect(() => {
    const from = before.current;
    before.current = undefined;
    if (!from || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    for (const [id, element] of elements.current) {
      const was = from.get(id);
      if (!was) continue;
      const now = element.getBoundingClientRect();
      const dx = was.left - now.left;
      const dy = was.top - now.top;
      if (dx === 0 && dy === 0) continue;
      element.animate(
        [{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }],
        { duration: 200, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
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
    register: (id: string) => (element: HTMLElement | null) => {
      if (element) elements.current.set(id, element);
      else elements.current.delete(id);
    },
  };
}
