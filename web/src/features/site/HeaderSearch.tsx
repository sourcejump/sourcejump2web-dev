"use client";
// Search the desktop rail, showing suggestions while the field is empty.
import { Search, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { api, type Schemas } from "@/api/client";
import { formatSince } from "@/features/runs/time";
import { classNames } from "@/ui/classNames";
import { Flag } from "@/ui/Flag";
import { Link } from "@/ui/Link";
import { loadSearchSuggestions } from "./searchSuggestions";

const PAUSE_MS = 110;
const SHOWN = 5;
const SUGGESTIONS_TTL_MS = 60_000;
/** Answers kept for text already searched; the oldest go first. */
const KEPT = 40;

interface Found {
  query: string;
  /** When the answer arrived, for the rows' "ago": time is read where data arrives, never while rendering. */
  at: Date;
  players: Schemas["PlayerSummary"][];
  maps: Schemas["MapSummary"][];
}

type State =
  | { status: "idle" }
  | { status: "searching" }
  | { status: "found"; found: Found }
  | { status: "failed" };

export function HeaderSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const listId = useId();
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [suggestions, setSuggestions] =
    useState<Awaited<ReturnType<typeof loadSearchSuggestions>>>();
  const [text, setText] = useState("");
  const [state, setState] = useState<State>({ status: "idle" });
  const [open, setOpen] = useState(false);
  /** On narrow screens the field is hidden behind a button until opened. */
  const [expanded, setExpanded] = useState(false);
  const [active, setActive] = useState(-1);
  const timer = useRef<number | undefined>(undefined);
  const controller = useRef<AbortController | null>(null);
  const sequence = useRef(0);
  const kept = useRef(new Map<string, Found>());

  const showSuggestions = open && !text.trim();
  const suggestionsLoading = useRef(false);
  const suggestionsExpireAt = useRef(0);

  function openSuggestions() {
    setOpen(true);
    if (suggestionsLoading.current || Date.now() < suggestionsExpireAt.current)
      return;
    suggestionsLoading.current = true;
    void loadSearchSuggestions().then((groups) => {
      setSuggestions(groups);
      suggestionsLoading.current = false;
      if (groups.length)
        suggestionsExpireAt.current = Date.now() + SUGGESTIONS_TTL_MS;
    });
  }

  // `/` focuses the search from anywhere that isn't already a text field.
  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (
        event.key !== "/" ||
        !root.current?.getClientRects().length ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) ||
        target.isContentEditable
      )
        return;
      event.preventDefault();
      setExpanded(true);
      requestAnimationFrame(() => input.current?.focus());
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // A page change closes the list; what was typed stays, so going back to it is one key away. Compared during
  // render, React's way to reset state when a value changes, so the old list never paints on the new page.
  const [shownOn, setShownOn] = useState(pathname);
  if (shownOn !== pathname) {
    setShownOn(pathname);
    setOpen(false);
    setExpanded(false);
  }

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      controller.current?.abort();
    },
    [],
  );

  function show(found: Found) {
    setState({ status: "found", found });
    setActive(-1);
  }

  function search(value: string) {
    const query = value.trim();
    window.clearTimeout(timer.current);
    // Abort on the keystroke, not when the pause ends: a request in flight answers text that's gone.
    controller.current?.abort();
    const seq = ++sequence.current;
    setActive(-1);
    setOpen(Boolean(query));
    if (!query) {
      setState({ status: "idle" });
      openSuggestions();
      return;
    }
    const known = kept.current.get(query.toLowerCase());
    if (known) {
      show({ ...known, query });
      return;
    }
    timer.current = window.setTimeout(async () => {
      const abort = new AbortController();
      controller.current = abort;
      // Results already up stay until the new ones land; only a first search shows "Searching".
      setState((current) =>
        current.status === "found" ? current : { status: "searching" },
      );
      try {
        const [players, maps] = await Promise.all([
          api.GET("/v1/players", {
            params: { query: { q: query, limit: SHOWN } },
            signal: abort.signal,
          }),
          api.GET("/v1/maps", {
            params: { query: { q: query, sort: "popular", limit: SHOWN } },
            signal: abort.signal,
          }),
        ]);
        if (seq !== sequence.current) return;
        if (!players.data && !maps.data) throw new Error("search failed");
        const found = {
          query,
          at: new Date(),
          players: players.data?.players ?? [],
          maps: maps.data?.maps ?? [],
        };
        kept.current.set(query.toLowerCase(), found);
        if (kept.current.size > KEPT) {
          kept.current.delete(kept.current.keys().next().value!);
        }
        show(found);
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
        if (seq === sequence.current) setState({ status: "failed" });
      }
    }, PAUSE_MS);
  }

  const found = state.status === "found" ? state.found : null;
  /** Every result in the order the arrow keys walk them: players, then maps. */
  const targets = found
    ? [
        ...found.players.map((p) => `/players/${p.steamid64}`),
        ...found.maps.map((m) => `/maps/${encodeURIComponent(m.name)}`),
      ]
    : (suggestions ?? []).flatMap(({ rows }) => rows.map(({ href }) => href));

  function close() {
    setOpen(false);
    setActive(-1);
  }

  function leave() {
    close();
    setExpanded(false);
    input.current?.blur();
  }

  function go(href: string) {
    leave();
    router.push(href);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      if (open) close();
      else if (trigger.current?.getClientRects().length) {
        setExpanded(false);
        trigger.current.focus();
      } else input.current?.blur();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (targets.length === 0 || (text.trim() && found?.query !== text.trim()))
        return;
      event.preventDefault();
      setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      // -1 is the field itself, so the keys walk field, results, field.
      const slots = targets.length + 1;
      const next = ((active + 1 + step + slots) % slots) - 1;
      setActive(next);
      if (next >= 0) {
        requestAnimationFrame(() =>
          document
            .getElementById(optionId(next))
            ?.scrollIntoView({ block: "nearest" }),
        );
      }
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const query = text.trim();
      if (active >= 0 && targets[active] && (!query || found?.query === query))
        go(targets[active]);
      // No result picked: the player search page holds every match, and finds a SteamID too.
      else if (query) go(`/players?q=${encodeURIComponent(query)}`);
    }
  }

  const optionId = (index: number) => `${listId}-${index}`;
  const showList = open && (state.status !== "idle" || showSuggestions);

  return (
    <div
      ref={root}
      className="relative flex items-center"
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        close();
        setExpanded(false);
      }}
    >
      {/* The button that opens the field where the header has no room for it. */}
      <button
        ref={trigger}
        type="button"
        aria-label="Search players and maps"
        onClick={() => {
          setExpanded(true);
          requestAnimationFrame(() => input.current?.focus());
        }}
        className={classNames(
          "text-text-muted hover:text-text hover:bg-surface-raised items-center justify-center rounded-md transition-colors duration-(--duration-fast)",
          "rail-collapsed:flex hidden h-10 w-full",
        )}
      >
        <Search aria-hidden className="size-4.5" />
      </button>
      <div
        role="search"
        className={classNames(
          "bg-gutter z-20 items-center",
          "rail-collapsed:absolute rail-collapsed:top-0 rail-collapsed:left-full rail-collapsed:ml-3 rail-collapsed:w-54 relative flex w-full",
          !expanded && "rail-collapsed:hidden",
        )}
      >
        <div className="group/field relative flex w-full items-center">
          <Search
            aria-hidden
            className="text-text-subtle group-focus-within/field:text-accent pointer-events-none absolute left-3 size-4.5 transition-colors duration-(--duration-fast)"
          />
          <input
            ref={input}
            // Text rather than search, so the browser adds no clear button of its own beside ours.
            type="text"
            inputMode="search"
            enterKeyHint="search"
            value={text}
            placeholder="Search players or maps"
            aria-label="Search players or maps"
            role="combobox"
            aria-expanded={showList}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? optionId(active) : undefined}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => {
              setText(event.target.value);
              search(event.target.value);
            }}
            onFocus={() => {
              if (!text.trim()) openSuggestions();
              else if (text.trim()) setOpen(true);
            }}
            onClick={() => {
              if (open) return;
              if (text.trim()) setOpen(true);
              else openSuggestions();
            }}
            onKeyDown={onKeyDown}
            className="border-border bg-surface text-text placeholder:text-text-subtle hover:border-border-strong focus:border-accent focus:bg-bg h-9 w-full rounded-md border pr-8 pl-10 text-sm transition-colors duration-(--duration-fast) outline-none"
          />
          {text ? (
            <button
              type="button"
              aria-label="Clear the search"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setText("");
                search("");
                input.current?.focus();
              }}
              className="text-text-subtle hover:text-text absolute right-2 flex size-6 items-center justify-center rounded-sm"
            >
              <X aria-hidden className="size-3.5" />
            </button>
          ) : null}
        </div>
        {showList && (
          <div
            id={listId}
            role="listbox"
            style={{
              maxHeight: "min(calc(var(--spacing) * 120), calc(100dvh - 9rem))",
            }}
            aria-label={
              showSuggestions ? "Search suggestions" : "Players and maps"
            }
            // Keeps the field focused while a result is clicked.
            onMouseDown={(event) => event.preventDefault()}
            className={classNames(
              "border-border-strong bg-surface-raised shadow-popover absolute top-full mt-2 overflow-y-auto overscroll-contain rounded-md border p-1.5 text-sm",
              "inset-x-0",
            )}
          >
            {showSuggestions && (
              <>
                {suggestions?.length ? (
                  suggestions.map(({ label, rows }, groupIndex) => (
                    <Group key={label} label={label}>
                      {rows.map(({ href, name, country, detail }, index) => {
                        const position =
                          suggestions
                            .slice(0, groupIndex)
                            .reduce(
                              (total, group) => total + group.rows.length,
                              0,
                            ) + index;
                        return (
                          <Option
                            key={position}
                            id={optionId(position)}
                            href={href}
                            active={active === position}
                            onPick={leave}
                            name={
                              <>
                                {country && <Flag code={country} />}
                                <span className="truncate">{name}</span>
                              </>
                            }
                            figure={detail}
                          />
                        );
                      })}
                    </Group>
                  ))
                ) : (
                  <p className="text-text-muted px-3 py-3">
                    {suggestions
                      ? "No suggestions available."
                      : "Loading suggestions…"}
                  </p>
                )}
              </>
            )}
            {state.status === "searching" && (
              <p className="text-text-muted px-3 py-4 text-center">
                Searching…
              </p>
            )}
            {state.status === "failed" && (
              <p className="text-text-muted px-3 py-4 text-center">
                Search isn&apos;t available right now. Try again in a moment.
              </p>
            )}
            {found &&
              (found.players.length === 0 && found.maps.length === 0 ? (
                <p className="text-text-muted px-3 py-4 text-center">
                  No players or maps match “{found.query}”.
                </p>
              ) : (
                <>
                  {found.players.length > 0 && (
                    <Group label="Players">
                      {found.players.map((player, index) => (
                        <Option
                          key={player.steamid64}
                          id={optionId(index)}
                          href={targets[index]!}
                          active={active === index}
                          onPick={leave}
                          name={
                            <>
                              <span className="truncate">{player.name}</span>
                              {player.country_code && (
                                <Flag code={player.country_code} />
                              )}
                            </>
                          }
                          figure={
                            player.latest_run?.finished_at
                              ? formatSince(
                                  player.latest_run?.finished_at,
                                  found.at,
                                )
                              : "No 2.0 runs"
                          }
                        />
                      ))}
                    </Group>
                  )}
                  {found.maps.length > 0 && (
                    <Group label="Maps">
                      {found.maps.map((map, i) => {
                        const index = found.players.length + i;
                        return (
                          <Option
                            key={map.name}
                            id={optionId(index)}
                            href={targets[index]!}
                            active={active === index}
                            onPick={leave}
                            kind={
                              map.tier != null
                                ? `Map · Tier ${map.tier}`
                                : "Map"
                            }
                            name={<span className="truncate">{map.name}</span>}
                            figure={`${map.players} ${map.players === 1 ? "player" : "players"}`}
                          />
                        );
                      })}
                    </Group>
                  )}
                  <div className="border-border mt-1.5 flex items-center justify-between gap-3 border-t px-2.5 pt-2.5 pb-1.5">
                    <Link
                      href={`/players?q=${encodeURIComponent(found.query)}`}
                      tabIndex={-1}
                      onClick={close}
                      className="text-accent hover:text-accent-hover truncate"
                    >
                      All players
                    </Link>
                    <Link
                      href={`/maps?q=${encodeURIComponent(found.query)}`}
                      tabIndex={-1}
                      onClick={close}
                      className="text-accent hover:text-accent-hover shrink-0"
                    >
                      All maps
                    </Link>
                  </div>
                </>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <div className="text-text-subtle px-2.5 pt-2 pb-1.5 text-xs tracking-widest uppercase">
        {label}
      </div>
      {children}
    </div>
  );
}

function Option({
  id,
  href,
  active,
  onPick,
  kind,
  name,
  figure,
}: {
  id: string;
  href: string;
  active: boolean;
  onPick: () => void;
  kind?: string;
  name: ReactNode;
  figure: string;
}) {
  return (
    <Link
      id={id}
      href={href}
      role="option"
      aria-selected={active}
      tabIndex={-1}
      onClick={onPick}
      className={classNames(
        "flex flex-col rounded-sm px-2.5 py-1.5 transition-colors duration-(--duration-fast)",
        active ? "bg-text/8" : "hover:bg-text/6",
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        {kind && (
          <span className="text-text-subtle text-xs leading-4">{kind}</span>
        )}
        <span className="text-text flex min-w-0 items-center gap-1.5 font-bold">
          {name}
        </span>
      </span>
      <span className="text-text-muted shrink-0 truncate text-xs tabular-nums">
        {figure}
      </span>
    </Link>
  );
}
