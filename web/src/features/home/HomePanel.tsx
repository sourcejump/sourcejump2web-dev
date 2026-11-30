// The home page's panel frame: a titled, bordered card with an "All" link to the section behind it.
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { classNames } from "@/ui/classNames";
import { Link } from "@/ui/Link";

export function Panel({
  title,
  href,
  icon,
  className,
  children,
}: {
  title: string;
  href: string;
  icon: LucideIcon;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={classNames(
        "border-border bg-surface @container flex flex-col overflow-hidden rounded-xl border",
        className,
      )}
    >
      <div className="border-border flex h-12 shrink-0 items-center justify-between border-b px-4">
        <PanelTitle title={title} icon={icon} />
        <AllLink href={href} />
      </div>
      {children}
    </section>
  );
}

export function PanelTitle({
  title,
  icon: Icon,
}: {
  title: string;
  icon: LucideIcon;
}) {
  return (
    <h2 className="font-display flex items-center gap-2 text-sm font-bold">
      <Icon aria-hidden className="text-accent size-4" />
      {title}
    </h2>
  );
}

export function AllLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="font-display text-text-muted hover:text-accent flex items-center gap-1 text-xs font-semibold transition-colors duration-(--duration-fast)"
    >
      View all
      <ArrowUpRight aria-hidden className="size-3.5" />
    </Link>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-text-muted p-5 text-sm">{children}</p>;
}
