"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/api/client";
import { formatTime } from "@/features/runs/time";

type BoardTop = { first: number; second: number | undefined };
const boards = new Map<
  string,
  { expires: number; top: Promise<BoardTop | undefined> }
>();

function boardTop(map: string, style: string, track: number) {
  const key = JSON.stringify([map, style, track]);
  const cached = boards.get(key);
  if (cached && cached.expires > Date.now()) return cached.top;

  const top = api
    .GET("/v1/maps/{map}/leaderboard", {
      params: { path: { map }, query: { style, track, limit: 2 } },
    })
    .then(({ data }) => {
      const [first, second] = data?.entries ?? [];
      if (first?.rank !== 1) return undefined;
      return {
        first: first.time,
        second: second?.rank === 2 ? second.time : undefined,
      };
    })
    .catch(() => undefined);
  boards.set(key, { expires: Date.now() + 60_000, top });
  if (boards.size > 100) {
    const oldest = boards.keys().next().value;
    if (oldest !== undefined) boards.delete(oldest);
  }
  return top;
}

export function WorldRecordLead({
  map,
  style,
  track,
  time,
  parenthesized = true,
}: {
  map: string;
  style: string;
  track: number;
  time: number;
  parenthesized?: boolean;
}) {
  const cell = useRef<HTMLSpanElement>(null);
  const [top, setTop] = useState<BoardTop>();

  useEffect(() => {
    const element = cell.current?.closest("td, li");
    if (!element) return;
    let current = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      void boardTop(map, style, track).then((value) => {
        if (current) setTop(value);
      });
    });
    observer.observe(element);
    return () => {
      current = false;
      observer.disconnect();
    };
  }, [map, style, track]);

  const lead =
    top?.first === time && top.second !== undefined
      ? top.second - time
      : undefined;
  const text =
    lead !== undefined && Math.round(lead * 1000) > 0
      ? `−${formatTime(lead)}`
      : undefined;
  return (
    <span
      ref={cell}
      className="text-success inline-block text-xs tabular-nums"
      aria-label={text ? `${text} against second place` : undefined}
      data-tooltip={text ? "Lead over second place" : undefined}
    >
      {text && (parenthesized ? `(${text})` : text)}
    </span>
  );
}
