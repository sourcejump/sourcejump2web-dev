import { tierParam } from "@/features/maps/tierParam";
import { currentStyles } from "@/features/ruleset/styles";
import { ChoiceMenu } from "@/ui/ChoiceMenu";
import { Link } from "@/ui/Link";
import { Pager } from "@/ui/Pager";
import { RecentRunTable } from "./RecentRunTable";
import {
  loadRecentRuns,
  recentRunsPageCount,
  recentRunsPageNumber,
  withCurrentRecords,
} from "./recentRunsPage";

const tracks = [
  { key: "all", label: "All" },
  { key: "main", label: "Main" },
  { key: "bonus", label: "Bonus" },
] as const;
type Track = (typeof tracks)[number]["key"];

export interface RecentRunsParams {
  style?: string;
  track?: string;
  /** The lowest tier shown. */
  tier?: string;
  /** "records": world records only. */
  show?: string;
  page?: string;
}

interface Filters {
  style?: string;
  track: Track;
  tier?: number;
  records: boolean;
}

export async function RecentRuns({ params }: { params: RecentRunsParams }) {
  const styles = await currentStyles();
  const filters: Filters = {
    style: styles.keys.find((key) => key === params.style),
    track: tracks.find((t) => t.key === params.track)?.key ?? "all",
    tier: tierParam(params.tier),
    records: params.show === "records",
  };
  const query = {
    style: filters.style,
    track: filters.track === "all" ? undefined : filters.track,
    min_tier: filters.tier,
    records: filters.records || undefined,
  };
  const page = recentRunsPageNumber(params.page);
  const list = await loadRecentRuns(query, page).catch(() => undefined);
  const tierCount = list?.tier_count;
  const pageCount = recentRunsPageCount(list?.total);
  const filtered =
    filters.records || filters.style || filters.tier || filters.track !== "all";

  // Only what differs from the defaults goes in the address, so the plain page stays /activity.
  const href = (choice: Partial<Filters>, page = 1) => {
    const next = { ...filters, ...choice };
    const search = new URLSearchParams();
    if (next.style) search.set("style", next.style);
    if (next.track !== "all") search.set("track", next.track);
    if (next.tier) search.set("tier", String(next.tier));
    if (next.records) search.set("show", "records");
    if (page > 1) search.set("page", String(page));
    const text = search.toString();
    return text ? `/activity?${text}` : "/activity";
  };

  return (
    <section
      aria-labelledby="recent-runs"
      className="border-border bg-surface @container min-w-0 rounded-xl border"
    >
      <header className="border-border flex flex-wrap items-center justify-between gap-2 border-b p-3">
        <h2 id="recent-runs" className="text-sm font-semibold">
          {filters.records ? "Recent world records" : "Recent runs"}
        </h2>
        {filtered && (
          <Link
            href="/activity"
            scroll={false}
            className="text-text-muted hover:text-accent text-xs"
          >
            Clear filters
          </Link>
        )}
        <div className="w-full @3xl:w-auto">
          <div className="grid gap-2 sm:flex sm:flex-wrap @xs:grid-cols-2 max-sm:[&>button]:gap-1 max-sm:[&>button]:px-2 max-sm:[&>button]:text-xs">
            <ChoiceMenu
              label="Show"
              options={[
                {
                  value: "all",
                  label: "All runs",
                  href: href({ records: false }),
                },
                {
                  value: "records",
                  label: "World records",
                  href: href({ records: true }),
                },
              ]}
              value={filters.records ? "records" : "all"}
            />
            {styles.keys.length > 1 && (
              <ChoiceMenu
                label="Style"
                options={[
                  { value: "", label: "All", href: href({ style: undefined }) },
                  ...styles.keys.map((key) => ({
                    value: key,
                    label: styles.name(key),
                    href: href({ style: key }),
                  })),
                ]}
                value={filters.style ?? ""}
              />
            )}
            <ChoiceMenu
              label="Track"
              options={tracks.map((t) => ({
                value: t.key,
                label: t.label,
                href: href({ track: t.key }),
              }))}
              value={filters.track}
            />
            {/* Tiers are the community's to set; until a tier count is published there's nothing to filter by. */}
            {tierCount != null && (
              <ChoiceMenu
                label="Lowest tier"
                options={[
                  { value: "", label: "Any", href: href({ tier: undefined }) },
                  ...Array.from({ length: tierCount }, (_, i) => ({
                    value: String(i + 1),
                    label: `Tier ${i + 1}`,
                    href: href({ tier: i + 1 }),
                  })),
                ]}
                value={filters.tier ? String(filters.tier) : ""}
              />
            )}
          </div>
        </div>
      </header>

      {!list ? (
        <p className="text-text-muted p-4 text-sm">
          Runs couldn&apos;t be loaded. Try again in a moment.
        </p>
      ) : !list.runs.length ? (
        <p className="text-text-muted flex flex-wrap items-center gap-2 p-4 text-sm">
          {page > 1 ? "No runs on this page." : "No runs match these filters."}
          {page > 1 && (
            <Link href={href({})} className="text-accent hover:underline">
              Back to page 1
            </Link>
          )}
        </p>
      ) : (
        <>
          <RecentRunTable
            runs={await withCurrentRecords(list.runs)}
            tierCount={tierCount}
            styleNames={Object.fromEntries(
              styles.keys.map((key) => [key, styles.name(key)]),
            )}
          />
          {pageCount > 1 && (
            <div className="border-border border-t px-3 py-2">
              <Pager
                page={page}
                pageCount={pageCount}
                total={list.total ?? undefined}
                noun={filters.records ? "world records" : "runs"}
                href={(page) => href({}, page)}
              />
            </div>
          )}
        </>
      )}
    </section>
  );
}
