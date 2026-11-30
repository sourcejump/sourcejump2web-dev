// The phone and tablet header: the sections menu, wordmark and account. Wide screens get the side panel instead.
import { Suspense } from "react";
import { Link } from "@/ui/Link";
import { AccountArea } from "./AccountArea";
import { HeaderSearch } from "./HeaderSearch";
import { SiteNav, SiteNavLinks } from "./SiteNav";
import { Wordmark } from "./Wordmark";

export function SiteHeader() {
  return (
    <header
      // Named so page fades leave the header in place (motion.css).
      style={{ viewTransitionName: "site-header" }}
      className="border-border bg-bg/90 sticky top-0 z-20 h-16 border-b backdrop-blur-md lg:hidden"
    >
      <div className="flex h-full items-center gap-2 px-4">
        <Suspense fallback={<SiteNavLinks pathname={null} mobile />}>
          <SiteNav mobile />
        </Suspense>
        <Link href="/" aria-label="SourceJump home" className="shrink-0">
          <Wordmark />
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <HeaderSearch compact />
          <Suspense>
            <AccountArea />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
