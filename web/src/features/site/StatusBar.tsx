// The bar pinned along the bottom of every page: who's on the servers and the month's runs, the ruleset in the
// middle, then SourceJump's community links. The figures depend on the API, so they stream in per request.
import { ScrollText } from "lucide-react";
import { connection } from "next/server";
import { Suspense } from "react";
import { monthRunTotals, onlineSummary } from "@/features/home/homeData";
import { classNames } from "@/ui/classNames";
import { Link } from "@/ui/Link";
import { communityLinks } from "./community";

const number = new Intl.NumberFormat("en");

export function StatusBar() {
  return (
    <footer className="border-border bg-bg/95 text-text-muted max-xs:gap-2 max-xs:px-2 fixed inset-x-0 bottom-0 z-30 flex h-10 items-center gap-4 border-t px-4 text-xs font-medium backdrop-blur-md lg:px-6">
      <div className="flex min-w-0 flex-1 items-center">
        <Suspense>
          <Figures />
        </Suspense>
      </div>
      <Link
        href="/ruleset"
        className="text-accent hover:text-accent-hover hidden shrink-0 items-center gap-1.5 text-sm font-bold transition-colors duration-(--duration-fast) lg:flex"
      >
        <ScrollText aria-hidden className="size-4" />
        Ruleset
      </Link>
      <nav
        aria-label="Community"
        className="hidden flex-1 items-center justify-end gap-0.5 lg:flex"
      >
        {communityLinks.map(({ label, href, Icon, size }) => (
          <a
            key={href}
            href={href}
            target="_blank"
            rel="noreferrer"
            aria-label={label}
            title={label}
            className="hover:bg-surface-raised hover:text-text max-xs:size-7 grid size-8 place-items-center rounded-md transition-colors duration-(--duration-fast)"
          >
            <Icon className={size} />
          </a>
        ))}
      </nav>
    </footer>
  );
}

async function Figures() {
  await connection();
  const [online, totals] = await Promise.all([
    onlineSummary(),
    monthRunTotals(),
  ]);
  const runs = totals?.points.reduce((sum, point) => sum + point.runs, 0);
  return (
    <ul className="divide-border flex items-center divide-x whitespace-nowrap">
      {online && (
        <li className="pr-4">
          <Link
            href="/servers"
            className="hover:text-text transition-colors duration-(--duration-fast)"
          >
            <span>
              <span
                className={online.players > 0 ? "text-success" : "text-danger"}
              >
                {number.format(online.players)}
              </span>{" "}
              online
            </span>
          </Link>
        </li>
      )}
      {online && (
        <li className="hidden items-center gap-2 px-4 xl:flex">
          <span
            aria-hidden
            className={classNames(
              "size-1.5 shrink-0 rounded-full",
              online.servers > 0 ? "bg-success" : "bg-danger",
            )}
          />
          <span>
            <span className="text-text">{online.servers}</span> servers up
          </span>
        </li>
      )}
      {runs != null && (
        <li className="hidden px-4 md:block">
          <span className="text-text">{number.format(runs)}</span> runs this
          month
        </li>
      )}
    </ul>
  );
}
