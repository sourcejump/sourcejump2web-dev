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
    <footer className="border-border bg-bg text-text-muted lg:bg-bg/95 fixed inset-x-0 bottom-0 z-30 flex h-14 items-center gap-4 border-t px-2 text-xs font-medium sm:px-4 lg:h-10 lg:px-6 lg:backdrop-blur-md">
      <div className="flex min-w-0 flex-1 items-center justify-center lg:justify-start">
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
            className="hover:bg-surface-raised hover:text-text max-compact:size-7 flex size-8 items-center justify-center rounded-md transition-colors duration-(--duration-fast) [&_svg]:block [&_svg]:shrink-0"
          >
            <Icon
              className={classNames(
                size,
                label === "Instagram" && "-translate-x-px translate-y-px",
              )}
            />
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
  const records = totals?.points.reduce(
    (sum, point) => sum + point.world_records,
    0,
  );
  return (
    <ul className="divide-border grid w-full max-w-sm auto-cols-fr grid-flow-col items-center divide-x text-center leading-tight whitespace-nowrap lg:flex lg:w-auto lg:max-w-none lg:text-left">
      {online && (
        <li className="lg:pr-4">
          <Link
            href="/servers"
            className="hover:text-text transition-colors duration-(--duration-fast) lg:flex lg:items-center lg:gap-2"
          >
            <span>
              <span
                className={classNames(
                  "tabular-nums max-lg:text-sm max-lg:font-semibold",
                  online.players > 0 ? "text-success" : "text-danger",
                )}
              >
                {number.format(online.players)}
              </span>{" "}
              <span className="text-2xs mt-0.5 block lg:hidden">Playing</span>
              <span className="hidden lg:inline">playing</span>
            </span>
          </Link>
        </li>
      )}
      {online && (
        <li className="lg:hidden xl:flex xl:items-center xl:gap-1 xl:px-4">
          <span className="text-text inline-flex items-center gap-1.5 max-lg:text-sm max-lg:font-semibold">
            <span
              aria-hidden
              className={classNames(
                "size-1.5 shrink-0",
                online.servers > 0 ? "bg-success" : "bg-danger",
              )}
            />
            {number.format(online.servers)}
          </span>{" "}
          <span className="text-2xs mt-0.5 block lg:hidden">
            Servers online
          </span>
          <span className="hidden xl:inline">servers online</span>
        </li>
      )}
      {runs != null && (
        <li className="lg:px-4" title="Runs this month">
          <span className="text-text max-lg:text-sm max-lg:font-semibold">
            {number.format(runs)}
          </span>{" "}
          <span className="text-2xs mt-0.5 block lg:hidden">Runs</span>
          <span className="hidden lg:inline">runs this month</span>
        </li>
      )}
      {records != null && (
        <li className="lg:hidden" title="World records this month">
          <span className="text-text text-sm font-semibold">
            {number.format(records)}
          </span>
          <span className="text-2xs mt-0.5 block">Records</span>
        </li>
      )}
    </ul>
  );
}
