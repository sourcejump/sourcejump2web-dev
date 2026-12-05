"use client";

import { useState } from "react";
import { PageErrorMessage } from "@/features/site/PageErrorMessage";
import { Button } from "@/ui/Button";
import { Page } from "@/ui/Page";

export function ErrorPreview() {
  const [recovered, setRecovered] = useState(false);
  if (!recovered) return <PageErrorMessage retry={() => setRecovered(true)} />;
  return (
    <Page width="fill" className="items-center justify-center gap-4 px-4 py-8">
      <h1 className="font-display text-2xl font-bold">Preview recovered</h1>
      <Button onClick={() => setRecovered(false)}>Show error again</Button>
    </Page>
  );
}
