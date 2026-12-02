// Maps page: every map with a finished run, searchable and filterable by tier, with its top times in a chosen style.
import type { Metadata } from "next";
import { MapList } from "@/features/maps/MapList";
import { Page } from "@/ui/Page";

export const metadata: Metadata = {
  title: "Maps",
  description: "Every map with a SourceJump run, and its world record.",
};

export default function MapsPage({ searchParams }: PageProps<"/maps">) {
  return (
    <Page className="gap-6">
      {/* The side panel already says where you are, so the heading is for screen readers only. */}
      <h1 className="sr-only">Maps</h1>
      {searchParams.then((params) => (
        <MapList params={firstValues(params)} />
      ))}
    </Page>
  );
}

/** A repeated query parameter counts by its first value. */
function firstValues(
  params: Record<string, string | string[] | undefined>,
): Record<string, string | undefined> {
  return Object.fromEntries(
    Object.entries(params).map(([key, value]) => [
      key,
      Array.isArray(value) ? value[0] : value,
    ]),
  );
}
