// The phone and tablet header: the sections menu, wordmark and account. Wide screens get the side panel instead.
import { Suspense } from "react";
import { Link } from "@/ui/Link";
import { AccountArea } from "./AccountArea";
import { SiteNav, SiteNavLinks } from "./SiteNav";
import { Wordmark } from "./Wordmark";

export function SiteHeader() {
  return (
    <header
      // Named so page fades leave the header in place (motion.css).
      style={{ viewTransitionName: "site-header" }}
      className="border-border bg-bg/90 sticky top-0 z-20 border-b backdrop-blur-md lg:hidden"
    >
      <div className="flex h-14 items-center gap-2 px-4">
        <Suspense fallback={<SiteNavLinks pathname={null} />}>
          <SiteNav />
        </Suspense>
        <Link href="/" aria-label="SourceJump home" className="shrink-0">
          <Wordmark />
        </Link>
        <div className="ml-auto">
          <Suspense>
            <AccountArea />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
