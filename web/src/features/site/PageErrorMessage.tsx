"use client";

import { ArrowLeft, OctagonAlert, RotateCw } from "lucide-react";
import { Button, ButtonLink } from "@/ui/Button";
import { Page } from "@/ui/Page";

export function PageErrorMessage({ retry }: { retry: () => void }) {
  return (
    <Page width="fill" className="items-center justify-center px-4 py-8">
      <section
        aria-labelledby="page-error-title"
        className="flex max-w-md flex-col items-center gap-3 text-center"
      >
        <OctagonAlert
          aria-hidden
          className="text-danger mb-2 size-14"
          strokeWidth={1.5}
        />
        <h1
          id="page-error-title"
          className="font-display text-2xl font-bold sm:text-3xl"
        >
          Something went wrong
        </h1>
        <p className="text-text-muted text-sm leading-relaxed text-pretty">
          This page couldn&apos;t be loaded. Try again in a moment.
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Button variant="primary" onClick={retry}>
            <RotateCw aria-hidden /> Try again
          </Button>
          <ButtonLink href="/">
            <ArrowLeft aria-hidden /> Go to the home page
          </ButtonLink>
        </div>
      </section>
    </Page>
  );
}
