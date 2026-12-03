"use client";

import { Menu as MenuIcon, ScrollText } from "lucide-react";
import { usePathname } from "next/navigation";
import { classNames } from "@/ui/classNames";
import { Link } from "@/ui/Link";
import { Menu, MenuSeparator } from "@/ui/Menu";
import { isCurrent, sections } from "./navigation";

const ruleset = { href: "/ruleset", label: "Ruleset", Icon: ScrollText };

export function SiteNav() {
  return <SiteNavLinks pathname={usePathname()} />;
}

export function SiteNavLinks({ pathname }: { pathname: string | null }) {
  return (
    <div className="[&:has(:popover-open)>button]:bg-surface-overlay [&:has(:popover-open)>button]:text-text shrink-0 [&_[role=menu]]:w-60">
      <Menu
        label="Sections"
        trigger={<MenuIcon aria-hidden className="size-4.5" />}
        triggerClassName="border-border text-text-muted hover:text-text flex size-9 items-center justify-center rounded-lg border"
      >
        {sections.map((item) => (
          <SectionLink key={item.href} item={item} pathname={pathname} />
        ))}
        <MenuSeparator />
        <SectionLink item={ruleset} pathname={pathname} />
      </Menu>
    </div>
  );
}

function SectionLink({
  item: { href, label, Icon },
  pathname,
}: {
  item: (typeof sections)[number] | typeof ruleset;
  pathname: string | null;
}) {
  const current = isCurrent(href, pathname);
  return (
    <Link
      href={href}
      role="menuitem"
      tabIndex={-1}
      aria-current={current ? "page" : undefined}
      className={classNames(
        "group focus-visible:bg-surface-overlay flex h-10 items-center gap-3 rounded-md px-3 transition-colors duration-(--duration-fast) outline-none",
        current
          ? "bg-accent-soft text-text font-semibold"
          : "text-text-muted hover:bg-surface-overlay hover:text-text focus-visible:text-text",
      )}
    >
      <Icon
        aria-hidden
        className={classNames(
          "size-4.5 shrink-0",
          current
            ? "text-accent"
            : "text-text-subtle group-hover:text-text-muted",
        )}
      />
      {label}
      {current && (
        <span aria-hidden className="bg-accent ml-auto size-1.5 rounded-full" />
      )}
    </Link>
  );
}
