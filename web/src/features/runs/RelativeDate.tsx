"use client";
// Relative run dates share one clock so labels refresh at minute and UTC-day boundaries without a timer per row.
import { useSyncExternalStore } from "react";
import {
  formatDate,
  formatDateTime,
  formatDaySince,
  formatSince,
} from "./time";

const listeners = new Set<() => void>();
let currentTime = Date.now();
let timer: ReturnType<typeof setTimeout> | undefined;

function notifyAtNextMinute() {
  if (timer) return;
  const delay = 60_000 - (Date.now() % 60_000);
  timer = setTimeout(() => {
    timer = undefined;
    currentTime = Date.now();
    listeners.forEach((listener) => listener());
    if (listeners.size > 0) notifyAtNextMinute();
  }, delay);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  notifyAtNextMinute();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearTimeout(timer);
      timer = undefined;
    }
  };
}

function getSnapshot() {
  return currentTime;
}

function getServerSnapshot() {
  return 0;
}

export function RelativeDate({
  iso,
  dayOnly = false,
  className,
}: {
  iso: string;
  /** Calendar labels such as "Today" for dates that have no time of day. */
  dayOnly?: boolean;
  className?: string;
}) {
  const now = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const date = now === 0 ? formatDate(iso) : undefined;
  const label =
    date ??
    (dayOnly
      ? formatDaySince(iso, new Date(now))
      : formatSince(iso, new Date(now)));

  return (
    <time
      dateTime={iso}
      data-tooltip={dayOnly ? formatDate(iso) : formatDateTime(iso)}
      className={className}
    >
      {label}
    </time>
  );
}
