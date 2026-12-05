"use client";

import { useRef, useState } from "react";

export function useStaffPages<T extends { older?: string | null }>(
  first: T,
  read: (cursor: string) => Promise<{ data?: T }>,
) {
  const [pages, setPages] = useState([first]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef(false);
  const older = pages.at(-1)?.older;

  async function go(target: number) {
    if (pending.current || target < 1) return;
    setFailed(false);
    if (target <= pages.length) {
      setPage(target);
      return;
    }
    if (target !== pages.length + 1 || !older) return;

    pending.current = true;
    setLoading(true);
    const result = await read(older).catch(() => undefined);
    pending.current = false;
    setLoading(false);
    if (!result?.data) {
      setFailed(true);
      return;
    }
    setPages([...pages, result.data]);
    setPage(target);
  }

  return {
    current: pages[page - 1] ?? first,
    page,
    pageCount: pages.length,
    more: Boolean(older),
    loading,
    failed,
    go,
  };
}
