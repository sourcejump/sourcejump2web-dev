"use client";

import { Menu as MenuIcon, ScrollText } from "lucide-react";
import { usePathname } from "next/navigation";
import { classNames } from "@/ui/classNames";
import { Menu, MenuLink, MenuSeparator } from "@/ui/Menu";
import { isCurrent, sections } from "./navigation";

const ruleset = { href: "/ruleset", label: "Ruleset", Icon: ScrollText };

export function SiteNav() {
  return <SiteNavLinks pathname={usePathname()} />;
}

export function SiteNavLinks({ pathname }: { pathname: string | null }) {
  return (
    <div className="shrink-0 [&_[role=menu]]:w-60">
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
    <MenuLink href={href} aria-current={current ? "page" : undefined}>
      <Icon
        aria-hidden
        className={classNames(
          "size-4.5 shrink-0",
          current ? "text-text" : "text-text-muted",
        )}
      />
      {label}
      {current && (
        <span aria-hidden className="bg-text ml-auto size-1.5 rounded-full" />
      )}
    </MenuLink>
  );
}
