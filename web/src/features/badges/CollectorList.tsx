"use client";
// The Collectors board: place, player, the last badge they earned and how many they earned by runs, 50 at a
// time. A signed-in viewer below the
// shown rows sees their own place in a line above the board.
import { type CSSProperties, useState } from "react";
import { api, type Schemas } from "@/api/client";
import { formatSince } from "@/features/runs/time";
import { Avatar } from "@/ui/Avatar";
import { Card } from "@/ui/Card";
import { Flag } from "@/ui/Flag";
import { Link } from "@/ui/Link";
import { ListFooter } from "@/ui/ListFooter";
import { Medal } from "@/ui/Medal";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/ui/Table";
import { BadgeLink } from "./BadgeLink";
import { BadgePicture } from "./BadgePicture";

const numbers = new Intl.NumberFormat("en");

export function CollectorList({ first }: { first: Schemas["Collectors"] }) {
  const [rows, setRows] = useState(first.players);
  const [cursor, setCursor] = useState(first.next_cursor);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const me = first.viewer;

  async function showMore(after: string) {
    setLoading(true);
    setFailed(false);
    const loaded = await api
      .GET("/v1/badges/collectors", { params: { query: { cursor: after } } })
      .then((result) => result.data)
      .catch(() => undefined);
    setLoading(false);
    if (!loaded) {
      setFailed(true);
      return;
    }
    setRows((shown) => [...shown, ...loaded.players]);
    setCursor(loaded.next_cursor);
  }

  if (rows.length === 0) {
    return (
      <Card className="text-text-muted">
        Nobody has earned a badge by a run yet.
      </Card>
    );
  }
  const meShown =
    me && rows.some((r) => r.player.steamid64 === me.player.steamid64);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-text-muted text-sm">
        Badges earned by runs. Badges staff hand out don&apos;t count here.
        {me && !meShown && (
          <>
            {" "}
            You&apos;re{" "}
            <span className="text-text tabular-nums">
              #{me.place}
            </span> with{" "}
            <span className="text-text tabular-nums">{me.earned}</span>.
          </>
        )}
      </p>
      <Table>
        <TableHead>
          <TableRow>
            <TableHeaderCell className="w-20">Place</TableHeaderCell>
            <TableHeaderCell>Player</TableHeaderCell>
            <TableHeaderCell className="hidden sm:table-cell">
              Latest
            </TableHeaderCell>
            <TableHeaderCell numeric>Badges</TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row, index) => (
            <TableRow
              key={row.player.steamid64}
              highlight={row.player.steamid64 === me?.player.steamid64}
              className="motion-enter"
              style={
                {
                  "--motion-delay": `${Math.min(index % 50, 10) * 20}ms`,
                } as CSSProperties
              }
            >
              <TableCell>
                <Medal placement={row.place} />
              </TableCell>
              <TableCell className="h-12">
                <span className="flex items-center gap-2">
                  <Link
                    href={`/players/${row.player.steamid64}`}
                    className="hover:text-accent flex min-w-0 items-center gap-3"
                  >
                    <Avatar
                      name={row.player.name}
                      src={row.player.avatar_url ?? undefined}
                      size="sm"
                    />
                    <span className="truncate">{row.player.name}</span>
                  </Link>
                  <Flag code={row.player.country_code} />
                </span>
              </TableCell>
              <TableCell className="hidden sm:table-cell">
                {row.latest && (
                  <span className="flex min-w-0 items-center gap-2">
                    <BadgeLink
                      id={row.latest.badge.id}
                      className="hover:text-accent focus-visible:outline-accent flex min-w-0 items-center gap-2 rounded-sm focus-visible:outline-2"
                    >
                      <BadgePicture
                        art={row.latest.badge.art}
                        className="size-7"
                      />
                      <span className="truncate">{row.latest.badge.name}</span>
                    </BadgeLink>
                    <time
                      dateTime={row.latest.earned_at}
                      suppressHydrationWarning
                      className="text-text-muted whitespace-nowrap"
                    >
                      {formatSince(row.latest.earned_at)}
                    </time>
                  </span>
                )}
              </TableCell>
              <TableCell className="text-right font-bold tabular-nums">
                {numbers.format(row.earned)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <ListFooter
        summary={`${numbers.format(rows.length)} of ${numbers.format(first.total)} players`}
        onShowMore={cursor ? () => void showMore(cursor) : undefined}
        loading={loading}
        failed={failed}
      />
    </div>
  );
}
