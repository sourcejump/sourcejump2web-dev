// The side panel on wide screens, fixed while the page scrolls: the mark, the sections, and the account.
// Collapsed (RailToggle), it narrows to a column of icons.
import { Suspense } from "react";
import { RailTwitch } from "@/features/home/HomeTwitch";
import { Link } from "@/ui/Link";
import { HeaderSearch } from "./HeaderSearch";
import { AccountArea } from "./AccountArea";
import { RailNav } from "./RailNav";
import { RailToggle } from "./RailToggle";
import { Wordmark } from "./Wordmark";

export function SideRail() {
  return (
    <aside
      id="side-rail"
      className="border-border bg-bg rail-collapsed:w-16 fixed top-0 bottom-10 left-0 z-20 hidden w-60 flex-col border-r transition-all duration-(--duration-fast) lg:flex"
    >
      <div className="rail-collapsed:justify-center rail-collapsed:px-0 flex h-20 shrink-0 items-center px-6">
        <Link href="/" aria-label="SourceJump home">
          <Wordmark className="rail-collapsed:hidden text-xl" />
          <Wordmark short className="rail-collapsed:inline hidden text-xl" />
        </Link>
      </div>
      <RailToggle />
      <div className="shrink-0 px-3">
        <HeaderSearch rail />
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto py-4">
        <Suspense fallback={<RailNav pathname={null} />}>
          <RailNav />
        </Suspense>
        <div className="rail-collapsed:hidden mt-auto">
          <Suspense>
            <RailTwitch />
          </Suspense>
        </div>
      </div>
      <div className="border-border rail-collapsed:flex rail-collapsed:justify-center rail-collapsed:px-3 border-t p-5 pt-4">
        <Suspense>
          <AccountArea block />
        </Suspense>
      </div>
    </aside>
  );
}
