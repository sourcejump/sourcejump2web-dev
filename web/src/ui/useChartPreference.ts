"use client";

import { useState, useSyncExternalStore } from "react";

const changeEvent = "sourcejump:chart-preference";
const fallback = new Map<string, string | null>();

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(changeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(changeEvent, onChange);
  };
}

function readPreference(key: string) {
  const storedInMemory = fallback.get(key);
  if (storedInMemory !== undefined) return storedInMemory;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function useChartPreference(id: string) {
  const key = `sourcejump:chart:${id}`;
  const preference = useSyncExternalStore(
    subscribe,
    () => readPreference(key),
    () => null,
  );

  function setPreference(value: string | null) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
      fallback.delete(key);
    } catch {
      fallback.set(key, value);
    }
    window.dispatchEvent(new Event(changeEvent));
  }

  return [preference, setPreference] as const;
}

export function useChartRange<Range extends string>(
  id: string,
  options: readonly { value: Range }[],
  defaultRange: Range,
) {
  const [preference, setPreference] = useChartPreference(`${id}:range`);
  const [point, setPoint] = useState<{ range: Range; index: number } | null>(
    null,
  );
  const range =
    options.find(({ value }) => value === preference)?.value ?? defaultRange;

  return {
    range,
    setRange(value: string) {
      setPoint(null);
      setPreference(value);
    },
    active: point?.range === range ? point.index : null,
    setActive(index: number | null) {
      setPoint(index === null ? null : { range, index });
    },
  };
}
