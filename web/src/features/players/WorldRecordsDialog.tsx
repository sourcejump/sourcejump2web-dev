"use client";

import { Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { api, type Schemas } from "@/api/client";
import { formatTime, trackName } from "@/features/runs/time";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Link } from "@/ui/Link";
import { ListFooter } from "@/ui/ListFooter";

function fetchRecords(player: string, cursor?: string, signal?: AbortSignal) {
  return api
    .GET("/v1/players/{player}/personal-bests", {
      params: { path: { player }, query: { records: true, limit: 50, cursor } },
      signal,
    })
    .then(({ data }) => data)
    .catch(() => undefined);
}

export function WorldRecordsDialog({
  open,
  player,
  total,
  styleNames,
  onClose,
}: {
  open: boolean;
  player: string;
  total: number;
  styleNames: Record<string, string>;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} scrollBody onClose={onClose} title="World records">
      {open &&
        (total > 0 ? (
          <WorldRecordList
            player={player}
            total={total}
            styleNames={styleNames}
          />
        ) : (
          <p className="text-text-muted text-sm">No world records yet.</p>
        ))}
    </Dialog>
  );
}

function WorldRecordList({
  player,
  total,
  styleNames,
}: {
  player: string;
  total: number;
  styleNames: Record<string, string>;
}) {
  const [page, setPage] = useState<Schemas["PersonalBestPage"]>();
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void fetchRecords(player, undefined, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (result) setPage(result);
      else setFailed(true);
    });
    return () => controller.abort();
  }, [attempt, player]);

  async function showMore(cursor: string) {
    setLoading(true);
    setFailed(false);
    const result = await fetchRecords(player, cursor);
    if (result) {
      setPage((previous) => ({
        ...result,
        personal_bests: [
          ...(previous?.personal_bests ?? []),
          ...result.personal_bests,
        ],
      }));
    } else setFailed(true);
    setLoading(false);
  }

  if (!page) {
    return failed ? (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="alert" className="text-danger text-sm">
          World records couldn’t be loaded.
        </p>
        <Button
          size="sm"
          onClick={() => {
            setFailed(false);
            setAttempt((value) => value + 1);
          }}
        >
          Retry
        </Button>
      </div>
    ) : (
      <p role="status" className="text-text-muted text-sm">
        Loading world records…
      </p>
    );
  }

  const entries = page.personal_bests;
  const cursor = page.next_cursor;
  if (!entries.length)
    return <p className="text-text-muted text-sm">No world records yet.</p>;
  return (
    <div className="grid gap-3">
      <ol className="grid gap-2">
        {entries.map((entry) => (
          <li
            key={entry.run_id}
            className="border-warning/35 bg-surface-raised hover:border-warning/65 focus-within:border-warning/65 relative isolate flex items-center justify-between gap-3 rounded-md border px-3 py-2.5"
          >
            <Link
              href={`/runs/${entry.run_id}`}
              aria-label={`View world record on ${entry.map}: ${formatTime(entry.time)}`}
              className="peer/run absolute inset-0 rounded-md"
            />
            <div className="pointer-events-none relative min-w-0">
              <Link
                href={`/maps/${entry.map}?style=${encodeURIComponent(entry.style)}${entry.track ? `&track=${entry.track}` : ""}`}
                className="hover:text-accent pointer-events-auto block w-fit max-w-full truncate text-sm font-semibold underline-offset-4 hover:underline"
              >
                {entry.map}
              </Link>
              <p className="text-text-muted text-xs">
                {styleNames[entry.style] ?? entry.style} ·{" "}
                {trackName(entry.track)}
              </p>
            </div>
            <span className="text-gold pointer-events-none relative inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold tabular-nums peer-hover/run:underline peer-focus-visible/run:underline">
              <Trophy aria-hidden className="size-3.5" />
              {formatTime(entry.time)}
            </span>
          </li>
        ))}
      </ol>
      <ListFooter
        summary={
          cursor
            ? `${entries.length} of ${total} world records`
            : `${entries.length} ${entries.length === 1 ? "world record" : "world records"}`
        }
        onShowMore={cursor ? () => void showMore(cursor) : undefined}
        loading={loading}
        failed={failed}
      />
    </div>
  );
}
