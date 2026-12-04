"use client";

import { useEffect, useState } from "react";
import { api, type Schemas } from "@/api/client";
import { RelativeDate } from "@/features/runs/RelativeDate";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { ListFooter } from "@/ui/ListFooter";
import { Medal } from "@/ui/Medal";
import { ProfileRunCard } from "./ProfileRunCard";
import { RunDialogLoading } from "./RunDialogLoading";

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
      <RunDialogLoading count={total} label="Loading world records…" />
    );
  }

  const entries = page.personal_bests;
  const cursor = page.next_cursor;
  if (!entries.length)
    return <p className="text-text-muted text-sm">No world records yet.</p>;
  return (
    <div className="grid grid-cols-1 gap-3">
      <ol className="grid grid-cols-1 gap-2">
        {entries.map((entry) => (
          <ProfileRunCard
            key={entry.run_id}
            run={entry}
            styleName={styleNames[entry.style] ?? entry.style}
            record="Current world record time"
            placement={<Medal placement={1} />}
            finishedAt={
              entry.finished_at && (
                <RelativeDate
                  iso={entry.finished_at}
                  timeOnAbsolute
                  className="basis-full"
                />
              )
            }
          />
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
