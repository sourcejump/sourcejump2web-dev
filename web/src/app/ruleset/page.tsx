// Ruleset page: the rules every connected server applies.
import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { RulesetView } from "@/features/ruleset/RulesetView";
import { Page } from "@/ui/Page";

export const metadata: Metadata = {
  title: "Ruleset",
  description: "The rules every server connected to SourceJump applies.",
};

export default function RulesetPage() {
  return (
    <Page
      width="fill"
      className="mx-auto max-w-2xl gap-4 px-4 py-5 lg:px-6 lg:py-7"
    >
      <header className="flex flex-col items-center gap-2 text-center">
        <ShieldCheck aria-hidden className="text-accent-hover size-7" />
        <h1 className="font-display text-xl font-bold text-balance sm:text-2xl">
          The rules every connected server applies.
        </h1>
        <p className="text-text-muted max-w-prose text-sm text-pretty">
          Each run records the ruleset version it was played under.
        </p>
      </header>
      <RulesetView />
    </Page>
  );
}
