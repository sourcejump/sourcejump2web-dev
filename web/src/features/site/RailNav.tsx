"use client";
// The side panel's section list. The current section reads in full white with its icon in the accent.
import { House, type LucideIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { classNames } from "@/ui/classNames";
import { Link } from "@/ui/Link";
import { isCurrent, sections } from "./navigation";

const items = [{ href: "/", label: "Home", Icon: House }, ...sections];

export function RailNav({ pathname }: { pathname?: string | null }) {
  const livePathname = usePathname();
  const current = pathname === undefined ? livePathname : pathname;
  return (
    <nav aria-label="Main">
      <ul className="flex flex-col gap-0.5 px-3">
        {items.map(({ href, label, Icon }) => (
          <Item
            key={href}
            href={href}
            label={label}
            Icon={Icon}
            active={isCurrent(href, current)}
          />
        ))}
      </ul>
    </nav>
  );
}

function Item({
  href,
  label,
  Icon,
  active,
}: {
  href: string;
  label: string;
  Icon: LucideIcon;
  active: boolean;
}) {
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        data-tooltip={label}
        data-tooltip-side="right"
        className={classNames(
          "group rail-collapsed:justify-center rail-collapsed:px-0 flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors duration-(--duration-fast)",
          active
            ? "text-text rail-collapsed:bg-surface font-bold"
            : "text-text-muted hover:bg-surface hover:text-text font-medium",
        )}
      >
        <Icon
          aria-hidden
          className={classNames(
            "size-4.5 shrink-0 transition-colors duration-(--duration-fast)",
            active
              ? "text-accent"
              : "text-text-subtle group-hover:text-text-muted",
          )}
        />
        <span className="rail-collapsed:sr-only">{label}</span>
        {active && (
          <span
            aria-hidden
            className="bg-accent rail-collapsed:hidden ml-auto size-1.5 rounded-full"
          />
        )}
      </Link>
    </li>
  );
}
