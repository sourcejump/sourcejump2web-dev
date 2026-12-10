"use client";
// Badges earned lately, newest first, a page at a time like the boards: player, badge (opening its dialog) and
// when. The badges page's Activity view lists every badge; a map's Badges view only the map's.
import { type CSSProperties, useState } from "react";
import { api, type Schemas } from "@/api/client";
import { formatSince } from "@/features/runs/time";
import { Avatar } from "@/ui/Avatar";
import { Card } from "@/ui/Card";
import { Flag } from "@/ui/Flag";
import { Link } from "@/ui/Link";
import { ListFooter } from "@/ui/ListFooter";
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

type Activity = Schemas["BadgeActivity"];

export function BadgeActivityList({
  first,
  map,
}: {
  first: Activity;
  /** The map whose badges these are; every badge when absent. */
  map?: string;
}) {
  const [earned, setEarned] = useState(first.earned);
  const [cursor, setCursor] = useState(first.next_cursor);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function showMore(after: string) {
    setLoading(true);
    setFailed(false);
    const query = { cursor: after };
    const loaded = await (
      map
        ? api.GET("/v1/maps/{map}/badges/activity", {
            params: { path: { map }, query },
          })
        : api.GET("/v1/badges/activity", { params: { query } })
    )
      .then((result) => result.data)
      .catch(() => undefined);
    setLoading(false);
    if (!loaded) {
      setFailed(true);
      return;
    }
    setEarned((shown) => [...shown, ...loaded.earned]);
    setCursor(loaded.next_cursor);
  }

  if (earned.length === 0) {
    return (
      <Card className="text-text-muted">Nobody has earned these yet.</Card>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <Table>
        <TableHead>
          <TableRow>
            <TableHeaderCell>Player</TableHeaderCell>
            <TableHeaderCell>Badge</TableHeaderCell>
            <TableHeaderCell numeric>When</TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {earned.map((row, index) => (
            <TableRow
              key={`${row.player.steamid64}-${row.badge.id}`}
              className="motion-enter"
              style={
                {
                  "--motion-delay": `${Math.min(index % 20, 10) * 20}ms`,
                } as CSSProperties
              }
            >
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
                  <span className="hidden sm:contents">
                    <Flag code={row.player.country_code} />
                  </span>
                </span>
              </TableCell>
              <TableCell>
                <BadgeLink
                  id={row.badge.id}
                  className="hover:text-accent focus-visible:outline-accent flex min-w-0 items-center gap-2 rounded-sm focus-visible:outline-2"
                >
                  <BadgePicture art={row.badge.art} className="size-7" />
                  <span className="truncate">{row.badge.name}</span>
                </BadgeLink>
              </TableCell>
              <TableCell className="text-text-muted text-right whitespace-nowrap">
                <time dateTime={row.earned_at} suppressHydrationWarning>
                  {formatSince(row.earned_at)}
                </time>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <ListFooter
        summary={`${earned.length} shown`}
        onShowMore={cursor ? () => void showMore(cursor) : undefined}
        loading={loading}
        failed={failed}
      />
    </div>
  );
}
