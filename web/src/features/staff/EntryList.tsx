"use client";
import { api, type Schemas } from "@/api/client";
import { DividedList } from "@/ui/Divided";
import { Pager } from "@/ui/Pager";
import { LogEntry } from "./LogEntry";
import { useStaffPages } from "./useStaffPages";

type Page = Schemas["LogEntries"];
export type EntriesAbout =
  { run: number } | { player: string } | { map: string };

function readOlder(about: EntriesAbout, before: string) {
  const query = { before };
  if ("run" in about) {
    return api.GET("/v1/staff/runs/{id}/log", {
      params: { path: { id: about.run }, query },
    });
  }
  if ("player" in about) {
    return api.GET("/v1/staff/players/{player}/log", {
      params: { path: { player: about.player }, query },
    });
  }
  return api.GET("/v1/staff/maps/{map}/log", {
    params: { path: { map: about.map }, query },
  });
}

export function EntryList({
  about,
  first,
  empty,
}: {
  about: EntriesAbout;
  first: Page;
  /** What to say when there are no entries. */
  empty: string;
}) {
  const { current, page, pageCount, more, loading, failed, go } = useStaffPages(
    first,
    (cursor) => readOlder(about, cursor),
  );
  const { entries } = current;

  if (entries.length === 0) {
    return <p className="text-text-muted text-sm">{empty}</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      <DividedList as="ul">
        {entries.map((entry) => (
          <LogEntry
            key={entry.id}
            entry={entry}
            run={"run" in about ? about.run : undefined}
          />
        ))}
      </DividedList>
      {failed && (
        <p className="text-danger text-sm">
          This page of entries couldn&apos;t be loaded. Try again.
        </p>
      )}
      {loading && (
        <p role="status" className="text-text-muted text-sm">
          Loading entries…
        </p>
      )}
      <Pager
        page={page}
        pageCount={pageCount}
        more={more}
        showJump={false}
        href={() => "#"}
        onPageChange={go}
      />
    </div>
  );
}
