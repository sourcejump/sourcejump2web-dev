"use client";
// Finding a map by part of its name, for a rule or a map set: results follow the typing once it pauses, and
// picking one hands back its ID and name.
import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { api, type Schemas } from "@/api/client";
import { Button } from "@/ui/Button";
import { Input } from "@/ui/Input";

type MapRef = Schemas["MapRef"];

/** How long typing must pause before the search is sent. */
const PAUSE_MS = 250;

export function MapPicker({
  label,
  pickLabel,
  exclude = [],
  onPick,
}: {
  label: string;
  /** The button on each result, such as "Pick" or "Add". */
  pickLabel: string;
  /** Names not to offer, such as maps already in a set. */
  exclude?: string[];
  onPick: (map: MapRef) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MapRef[]>([]);

  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      api
        .GET("/v1/staff/badges/maps", {
          params: { query: { q } },
          signal: abort.signal,
        })
        .then((result) => result.data && setResults(result.data))
        .catch(() => {});
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query]);

  const shown = query.trim()
    ? results.filter((map) => !exclude.includes(map.name))
    : [];
  return (
    <div className="flex flex-col gap-2">
      <Input
        icon={Search}
        aria-label={label}
        placeholder={label}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {shown.length > 0 && (
        <ul className="border-border flex max-h-56 flex-col overflow-y-auto rounded-md border">
          {shown.map((map) => (
            <li
              key={map.id}
              className="border-border flex items-center justify-between gap-3 border-b px-3 py-1.5 last:border-b-0"
            >
              <span className="text-sm">{map.name}</span>
              <Button
                variant="soft"
                size="xs"
                onClick={() => {
                  onPick(map);
                  setQuery("");
                }}
              >
                {pickLabel}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
