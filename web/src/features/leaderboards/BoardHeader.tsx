// The top of a leaderboards page: an icon tile, the title and a line about the board, with the board's choices
// beside it on wide screens and below it on narrow ones.
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "@/ui/Link";

export function BoardHeader({
  title,
  description,
  back,
  children,
}: {
  title: string;
  description: ReactNode;
  /** A link back to the overview, for the full lists. */
  back?: { href: string; label: string };
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-5">
      {back && (
        <Link
          href={back.href}
          className="font-display text-text-muted hover:text-accent flex items-center gap-1.5 self-start text-xs font-semibold transition-colors duration-(--duration-fast)"
        >
          <ArrowLeft aria-hidden className="size-3.5" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-col gap-5 @3xl:flex-row @3xl:items-end @3xl:justify-between">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="font-display text-2xl font-bold text-balance @xl:text-3xl">
            {title}
          </h1>
          <p className="text-text-muted text-sm text-pretty">{description}</p>
        </div>
        {children}
      </div>
    </header>
  );
}
