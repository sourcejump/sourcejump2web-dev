// The phone and tablet header includes the sections menu, wordmark, account and community links.
import { Suspense } from "react";
import { Link } from "@/ui/Link";
import { AccountArea } from "./AccountArea";
import { CommunityLinks } from "./CommunityLinks";
import { SiteNav, SiteNavLinks } from "./SiteNav";
import { Wordmark } from "./Wordmark";

export function SiteHeader() {
  return (
    <header
      // Named so page fades leave the header in place (motion.css).
      style={{ viewTransitionName: "site-header" }}
      className="border-border bg-bg/90 sticky top-0 z-20 border-b backdrop-blur-md lg:hidden"
    >
      <div className="grid grid-cols-2 items-center px-3 sm:grid-cols-3 sm:px-4">
        <div className="flex h-14 items-center gap-2.5">
          <Suspense fallback={<SiteNavLinks pathname={null} />}>
            <SiteNav />
          </Suspense>
          <Link href="/" aria-label="SourceJump home" className="shrink-0">
            <Wordmark />
          </Link>
        </div>
        <div className="col-start-2 row-start-1 justify-self-end sm:col-start-3">
          <Suspense>
            <AccountArea />
          </Suspense>
        </div>
        <CommunityLinks
          className="border-border col-span-2 flex h-10 items-center justify-center gap-1 border-t sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:border-t-0"
          linkClassName="size-9"
        />
      </div>
    </header>
  );
}
