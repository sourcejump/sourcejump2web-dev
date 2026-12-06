"use client";
// Live player and map search. A brief debounce limits requests during typing, and
// cached answers make backspacing to a previous query immediate.
import { ChevronRight, Map as MapIcon, Search, Users, X } from "lucide-react";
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
import { Avatar } from "@/ui/Avatar";
import { classNames } from "@/ui/classNames";
import { dropdownPanel } from "@/ui/controlStyles";
import { Flag } from "@/ui/Flag";
import { Link } from "@/ui/Link";

const PAUSE_MS = 55;
const SHOWN = 5;
/** Answers kept for text already searched; the oldest go first. */
const KEPT = 40;
/** Matches the API's cap on search length (`name_search::MAX_QUERY_CHARS`). */
const MAX_CHARS = 80;

interface Found {
  query: string;
  /** When the answer arrived, for the rows' "ago": time is read where data arrives, never while rendering. */
  at: Date;
  players: Schemas["PlayerSummary"][];
  maps: Schemas["MapSummary"][];
}

type State =
  | { status: "idle" }
  | { status: "pending" }
  | { status: "found"; found: Found }
  | { status: "failed" };

export function HeaderSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const listId = useId();
  const fieldId = useId();
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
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
      return;
    }
    const known = kept.current.get(query.toLowerCase());
    if (known) {
      setState({ status: "found", found: { ...known, query } });
      return;
    }
    setState({ status: "pending" });
    timer.current = window.setTimeout(async () => {
      const abort = new AbortController();
      controller.current = abort;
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
        setState({ status: "found", found });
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
    : [];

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
      if (targets.length === 0) return;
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
      if (active >= 0 && targets[active]) go(targets[active]);
      // No result picked: the player search page holds every match, and finds a SteamID too.
      else if (query) go(`/players?q=${encodeURIComponent(query)}`);
    }
  }

  const optionId = (index: number) => `${listId}-${index}`;
  const showList =
    open && (state.status === "found" || state.status === "failed");

  function reopen() {
    if (text.trim()) setOpen(true);
  }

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
        aria-expanded={expanded}
        aria-controls={fieldId}
        onClick={() => {
          setExpanded(true);
          requestAnimationFrame(() => input.current?.focus());
        }}
        className={classNames(
          "text-text-muted hover:text-text hover:bg-surface-raised aria-expanded:bg-text/5 aria-expanded:text-text items-center justify-center rounded-md transition-colors duration-(--duration-fast)",
          "rail-collapsed:flex hidden h-10 w-full",
        )}
      >
        <Search aria-hidden className="size-4.5" />
      </button>
      <div
        id={fieldId}
        role="search"
        className={classNames(
          "bg-gutter z-20 items-center",
          "rail-collapsed:absolute rail-collapsed:top-0 rail-collapsed:left-full rail-collapsed:ml-2 rail-collapsed:w-54 rail-collapsed:rounded-md rail-collapsed:shadow-popover relative flex w-full",
          expanded && "motion-safe:rail-collapsed:motion-search-reveal",
          !expanded && "rail-collapsed:hidden",
        )}
      >
        <div className="group/field relative flex w-full items-center">
          <Search
            aria-hidden
            className="text-text-subtle pointer-events-none absolute left-3 size-4.5 transition-colors duration-(--duration-fast)"
          />
          <input
            ref={input}
            // Text rather than search, so the browser adds no clear button of its own beside ours.
            type="text"
            inputMode="search"
            enterKeyHint="search"
            value={text}
            placeholder="Search players or maps"
            maxLength={MAX_CHARS}
            aria-label="Search players or maps"
            role="combobox"
            aria-busy={state.status === "pending" && open}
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
            onFocus={reopen}
            onClick={reopen}
            onKeyDown={onKeyDown}
            className="border-border bg-surface text-text placeholder:text-text-subtle hover:border-border-strong focus:border-border-strong h-9 w-full rounded-md border pr-8 pl-10 text-sm outline-hidden transition-colors duration-(--duration-fast)"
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
              className="text-text-subtle hover:text-text absolute right-2 flex size-6 cursor-pointer items-center justify-center rounded-sm"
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
            aria-label="Players and maps"
            // Keeps the field focused while a result is clicked.
            onMouseDown={(event) => event.preventDefault()}
            className={classNames(
              dropdownPanel,
              "motion-safe:motion-tooltip-enter absolute top-full mt-1.5 origin-top overflow-y-auto overscroll-contain p-1",
              "inset-x-0",
            )}
          >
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
                          visual={
                            <Avatar
                              name={player.name}
                              src={player.avatar_url ?? undefined}
                              size="sm"
                            />
                          }
                          id={optionId(index)}
                          href={targets[index]!}
                          active={active === index}
                          onPick={leave}
                          name={
                            <>
                              <span className="truncate">{player.name}</span>
                              {player.country_code && (
                                <Flag code={player.country_code} size="sm" />
                              )}
                            </>
                          }
                          detail={
                            player.latest_run?.finished_at
                              ? `Last run · ${formatSince(
                                  player.latest_run?.finished_at,
                                  found.at,
                                )}`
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
                            visual={
                              <span className="border-border bg-surface-raised text-text-muted grid size-6 shrink-0 place-items-center rounded-md border">
                                <MapIcon aria-hidden className="size-3.5" />
                              </span>
                            }
                            id={optionId(index)}
                            href={targets[index]!}
                            active={active === index}
                            onPick={leave}
                            name={<span className="truncate">{map.name}</span>}
                            detail={`${map.tier == null ? "" : `Tier ${map.tier} · `}${map.players} ${map.players === 1 ? "player" : "players"}`}
                          />
                        );
                      })}
                    </Group>
                  )}
                  <div className="border-border mt-1 flex items-center justify-between gap-2 border-t p-1">
                    <Link
                      href={`/players?q=${encodeURIComponent(found.query)}`}
                      tabIndex={-1}
                      onClick={close}
                      className="text-text-muted hover:bg-text/5 hover:text-text truncate rounded-md px-1.5 py-1 text-xs font-medium"
                    >
                      All players
                    </Link>
                    <Link
                      href={`/maps?q=${encodeURIComponent(found.query)}`}
                      tabIndex={-1}
                      onClick={close}
                      className="text-text-muted hover:bg-text/5 hover:text-text shrink-0 rounded-md px-1.5 py-1 text-xs font-medium"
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

const categories = {
  Players: { Icon: Users, color: "text-accent-hover" },
  Maps: { Icon: MapIcon, color: "text-search-map" },
};

type SearchCategory = keyof typeof categories;

function Group({
  label,
  children,
}: {
  label: SearchCategory;
  children: ReactNode;
}) {
  const { Icon, color } = categories[label];
  return (
    <div
      role="group"
      aria-label={label}
      className="border-border not-first:mt-1 not-first:border-t"
    >
      <div
        className={classNames(
          "flex items-center gap-1.5 px-2 pt-2 pb-1 text-xs font-semibold",
          color,
        )}
      >
        <Icon aria-hidden className="size-3.5" />
        {label}
      </div>
      {children}
    </div>
  );
}

function Option({
  visual,
  id,
  href,
  active,
  onPick,
  name,
  detail,
}: {
  visual: ReactNode;
  id: string;
  href: string;
  active: boolean;
  onPick: () => void;
  name: ReactNode;
  detail: string;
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
        "group/result flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 transition-colors duration-(--duration-fast)",
        active ? "bg-text/10" : "hover:bg-text/5",
      )}
    >
      {visual}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-text flex min-w-0 items-center gap-1.5 font-semibold">
          {name}
        </span>
        <span className="text-text-muted truncate text-xs tabular-nums">
          {detail}
        </span>
      </span>
      <ChevronRight
        aria-hidden
        className="text-text-muted size-3.5 shrink-0 opacity-0 group-hover/result:opacity-100 group-aria-selected/result:opacity-100 motion-safe:transition-opacity"
      />
    </Link>
  );
}
