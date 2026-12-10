import { Search } from "lucide-react";
import Form from "next/form";
import type { Schemas } from "@/api/client";
import { formatDate } from "@/features/runs/time";
import { Button } from "@/ui/Button";
import { ChoiceBar } from "@/ui/ChoiceBar";
import { ChoiceMenu } from "@/ui/ChoiceMenu";
import { Input } from "@/ui/Input";
import { Page } from "@/ui/Page";
import { Pager } from "@/ui/Pager";
import { LogEntry } from "./LogEntry";
import { ReadFailure } from "./ReadFailure";
import { type LogKind as Kind, type LogPage, readStaffLog } from "./staffLog";

const kinds: { value: Kind | "all"; label: string }[] = [
  { value: "all", label: "Everything" },
  { value: "players", label: "Players and bans" },
  { value: "runs", label: "Runs" },
  { value: "servers", label: "Servers and keys" },
  { value: "maps", label: "Maps" },
  { value: "rules", label: "Rules" },
  { value: "posts", label: "Posts and comments" },
  { value: "badges", label: "Badges" },
];

/** Reads the kind from the address; anything else is everything. */
function logKind(value: string | undefined): Kind | undefined {
  return kinds.find((kind) => kind.value === value && value !== "all")
    ?.value as Kind | undefined;
}

export function StaffLogsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Page width="fill" className="gap-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-display text-3xl font-bold">Staff logs</h1>
      </header>
      {searchParams.then(({ page, before, after, kind, about }) => (
        <StaffLogList
          pageNumber={typeof page === "string" ? Number(page) : 1}
          query={{
            before: typeof before === "string" ? before : undefined,
            after: typeof after === "string" ? after : undefined,
            kind: logKind(typeof kind === "string" ? kind : undefined),
            about: typeof about === "string" ? about : undefined,
          }}
        />
      ))}
    </Page>
  );
}

async function StaffLogList({
  query,
  pageNumber,
}: {
  query: LogPage;
  pageNumber: number;
}) {
  const page =
    Number.isSafeInteger(pageNumber) &&
    pageNumber >= 2 &&
    pageNumber < Number.MAX_SAFE_INTEGER &&
    Boolean(query.before) !== Boolean(query.after)
      ? pageNumber
      : 1;
  const logQuery =
    page === 1 ? { kind: query.kind, about: query.about } : query;
  const result = await readStaffLog(logQuery);
  const path = "/staff";
  const about = query.about?.trim() ?? "";
  // Paging and the kind menu keep the other filter.
  const href = (choice: {
    kind?: Kind | "all";
    page?: number;
    before?: string;
    after?: string;
  }) => {
    const kind = choice.kind ?? query.kind;
    const params = new URLSearchParams();
    if (kind && kind !== "all") params.set("kind", kind);
    if (about) params.set("about", about);
    if (choice.page && choice.page > 1) params.set("page", String(choice.page));
    if (choice.before) params.set("before", choice.before);
    if (choice.after) params.set("after", choice.after);
    const text = params.toString();
    return text ? `${path}?${text}` : path;
  };
  const filters = (
    <ChoiceBar>
      <ChoiceMenu
        label="Action"
        options={kinds.map((kind) => ({
          ...kind,
          href: href({ kind: kind.value }),
        }))}
        value={query.kind ?? "all"}
      />
      <Form
        key={about}
        action={path}
        prefetch={false}
        className="flex w-full min-w-0 gap-2 sm:w-auto sm:max-w-md sm:flex-1"
      >
        {query.kind && <input type="hidden" name="kind" value={query.kind} />}
        <Input
          icon={Search}
          size="sm"
          type="search"
          name="about"
          defaultValue={about}
          placeholder="SteamID, map, run, key or server"
          aria-label="Find entries about"
          className="min-w-0 flex-1"
        />
        <Button type="submit" className="self-center" size="sm">
          Find
        </Button>
      </Form>
    </ChoiceBar>
  );
  if (!("data" in result)) {
    return (
      <div className="flex flex-col gap-4">
        {filters}
        <ReadFailure failure={result} />
      </div>
    );
  }
  const log = result.data;
  const filtered = Boolean(query.kind || about);
  const days = new Map<string, Schemas["StaffLogEntry"][]>();
  for (const entry of log.entries) {
    const day = entry.at.slice(0, 10);
    const entries = days.get(day);
    if (entries) entries.push(entry);
    else days.set(day, [entry]);
  }
  return (
    <div className="flex flex-col gap-4">
      {filters}
      {days.size === 0 && (
        <p className="border-border bg-surface text-text-muted rounded-xl border p-4 text-sm">
          {filtered ? "No entries match." : "No staff actions yet."}
        </p>
      )}
      {[...days].map(([day, entries]) => (
        <section
          key={day}
          aria-labelledby={`staff-log-${day}`}
          className="border-border bg-surface overflow-hidden rounded-xl border"
        >
          <div className="border-border bg-surface-raised flex items-center justify-between gap-2 border-b px-4 py-2.5">
            <h2
              id={`staff-log-${day}`}
              className="text-sm font-semibold tabular-nums"
            >
              {formatDate(`${day}T00:00:00Z`)}
            </h2>
            <span className="text-text-subtle text-xs">UTC</span>
          </div>
          <ol className="divide-border divide-y">
            {entries.map((entry) => (
              <LogEntry key={entry.id} entry={entry} audit />
            ))}
          </ol>
        </section>
      ))}
      {(log.older || log.newer) && (
        <Pager
          page={page}
          pageCount={page}
          more={Boolean(log.older)}
          showJump={false}
          href={(target) => {
            if (target === 1) return href({});
            if (target === page + 1 && log.older)
              return href({ page: target, before: log.older });
            if (target === page - 1 && log.newer)
              return href({ page: target, after: log.newer });
            return href({ page, before: query.before, after: query.after });
          }}
        />
      )}
    </div>
  );
}
