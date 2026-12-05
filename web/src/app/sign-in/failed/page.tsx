// Where sign-in lands when Steam didn't confirm it.
import type { Metadata } from "next";
import { CircleX, House } from "lucide-react";
import { SteamSignInAction } from "@/features/site/SignInButton";
import { Link } from "@/ui/Link";
import { Page } from "@/ui/Page";

export const metadata: Metadata = {
  title: "Sign in failed",
  robots: { index: false },
};

export default function SignInFailedPage() {
  return (
    <Page width="fill" className="bg-bg items-center justify-center px-4 py-8">
      <section
        aria-labelledby="sign-in-failure-title"
        className="border-border bg-surface w-full max-w-xl rounded-xl border p-6 sm:p-10 lg:p-12"
      >
        <h1
          id="sign-in-failure-title"
          className="font-display flex items-center gap-2.5 text-2xl font-bold sm:text-3xl"
        >
          <CircleX
            aria-hidden
            className="text-danger size-6 shrink-0 sm:size-7"
          />
          Sign in failed
        </h1>
        <p className="text-danger mt-2 text-sm leading-relaxed">
          Steam didn&apos;t confirm your sign-in. The request may have timed
          out.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <SteamSignInAction href="/v1/auth/steam" />
          <Link
            href="/"
            className="border-text-subtle/70 bg-surface-overlay text-text hover:bg-text/12 hover:border-text-subtle focus-visible:outline-accent inline-flex h-11 items-center gap-2 rounded-lg border px-4 text-sm font-semibold transition-colors duration-(--duration-fast)"
          >
            <House aria-hidden className="size-4" />
            Go to the home page
          </Link>
        </div>
      </section>
    </Page>
  );
}
