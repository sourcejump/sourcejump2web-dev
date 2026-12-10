// Root layout: fonts, global styles, the side panel and status bar, the run dialog, and site-wide metadata.
import type { Metadata } from "next";
import { Geist_Mono, Manrope, Play } from "next/font/google";
import { Suspense } from "react";
import { BadgeDialogHost } from "@/features/badges/BadgeDialogHost";
import { RunDialogHost } from "@/features/runs/RunDialogHost";
import { RAIL_SCRIPT } from "@/features/site/railState";
import { SideRail } from "@/features/site/SideRail";
import { SITE_CARD } from "@/features/site/linkPreview";
import { SiteHeader } from "@/features/site/SiteHeader";
import { StatusBar } from "@/features/site/StatusBar";
import { NavigationProgress } from "@/ui/NavigationProgress";
import { SiteTooltips } from "@/ui/SiteTooltips";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "latin-ext"],
});
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "latin-ext"],
});
// The wordmark's face, kept from the original site.
const play = Play({
  variable: "--font-play",
  weight: ["700"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Link previews need whole addresses, such as the site card's; `SJ_SITE_URL` is set when building (next.config).
  metadataBase: new URL(process.env.SJ_SITE_URL ?? "http://localhost:3000"),
  title: { default: "SourceJump", template: "%s · SourceJump" },
  description:
    "Global records for the Counter-Strike: Source bunnyhop community.",
  // Pages without a link preview of their own show the site's card, under their own title.
  openGraph: { siteName: "SourceJump", type: "website", images: [SITE_CARD] },
  twitter: { card: "summary_large_image", images: [SITE_CARD] },
};

// Pages wait for their data and arrive whole; the progress bar covers the wait.
export const instant = false;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${geistMono.variable} ${play.variable} h-full antialiased`}
      // RAIL_SCRIPT may mark the side panel collapsed before React loads.
      suppressHydrationWarning
    >
      <head>
        {/* Hosts like the v0 preview can inject their own script ahead of this one, so React may compare
            it against theirs while hydrating; the content is fixed, so the mismatch is safe to ignore. */}
        <script
          id="sj-rail-script"
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: RAIL_SCRIPT }}
        />
      </head>
      <body className="min-h-full">
        <NavigationProgress />
        <SiteHeader />
        <SideRail />
        {/* The side panel and status bar stay fixed while the page scrolls past them; the padding keeps
            content clear of both. A container, so page layouts can respond to the space they actually get. */}
        <div className="lg:rail-collapsed:pl-16 @container flex min-h-svh flex-col pb-14 transition-all duration-(--duration-fast) lg:pb-10 lg:pl-60">
          {children}
        </div>
        <StatusBar />
        <Suspense>
          <SiteTooltips />
        </Suspense>
        {/* The run dialog, over whichever page opened it (`?run=` in the address). */}
        <Suspense>
          <RunDialogHost />
        </Suspense>
        {/* The badge dialog, likewise (`?badge=`). Dialogs stack in the order they open, so a run opened
            from a badge shows over it. */}
        <Suspense>
          <BadgeDialogHost />
        </Suspense>
      </body>
    </html>
  );
}
