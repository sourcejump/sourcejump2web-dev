// Paging a leaderboard without a wait, as on the Activity board: the server sends the chunk of players the page
// asked for falls in, pages within it turn here at once, and the chunks either side load ahead, so Next and
// Previous never wait. The page lives in the address (pushed, so Back works), and the pager's links and form still
// work without script.
import { useSearchParams } from "next/navigation";
import {
  type FormEvent,
  type MouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { api, type Schemas } from "@/api/client";
import {
  pageNumber,
  STANDINGS_CHUNK,
  STANDINGS_PAGE_SIZE as PAGE_SIZE,
  standingsChunk,
} from "./boardRoute";

type Standing = Schemas["ListedStanding"];

export function useStandingsPages({
  ranking,
  apiQuery,
  first,
  firstChunk,
  total,
}: {
  ranking: Schemas["Ranking"];
  /** What the API takes for this board, without the paging. */
  apiQuery: Record<string, string | undefined>;
  /** The chunk of standings sent by the server. */
  first: Standing[];
  firstChunk: number;
  total: number;
}) {
  const params = useSearchParams();
  const pages = params.getAll("page");
  const asked = pageNumber(pages.length === 1 ? pages[0] : undefined);
  const [chunks, setChunks] = useState<Record<number, Standing[]>>({
    [firstChunk]: first,
  });
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(new Map<number, Promise<boolean>>());
  /** The chunks loaded so far, read by `load` without waiting for a render. */
  const loaded = useRef(chunks);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(asked, pageCount);

  const load = useCallback(
    (k: number): Promise<boolean> => {
      if (loaded.current[k]) return Promise.resolve(true);
      const pending = inFlight.current.get(k);
      if (pending) return pending;
      const request = api
        .GET("/v1/leaderboards/{ranking}", {
          params: {
            path: { ranking },
            query: {
              ...apiQuery,
              limit: STANDINGS_CHUNK,
              offset: k * STANDINGS_CHUNK,
            },
          },
        })
        .then((result) => result.data)
        .catch(() => undefined)
        .then((list) => {
          inFlight.current.delete(k);
          if (!list) {
            setFailed(true);
            return false;
          }
          setFailed(false);
          loaded.current = { ...loaded.current, [k]: list.standings };
          setChunks(loaded.current);
          return true;
        });
      inFlight.current.set(k, request);
      return request;
    },
    [ranking, apiQuery],
  );

  // The page shown, and the chunks either side of it, ready before they're asked for.
  const shownChunk = standingsChunk(page);
  useEffect(() => {
    void load(shownChunk).then((ok) => {
      if (!ok) return;
      if ((shownChunk + 1) * STANDINGS_CHUNK < total) void load(shownChunk + 1);
      if (shownChunk > 0) void load(shownChunk - 1);
    });
  }, [shownChunk, total, load]);

  /** The page in the address, keeping the ranking and board filters. */
  const pageHref = useCallback(
    (to: number) => {
      const search = new URLSearchParams(params.toString());
      if (to > 1) search.set("page", String(to));
      else search.delete("page");
      const text = search.toString();
      return text ? `/leaderboards?${text}` : "/leaderboards";
    },
    [params],
  );

  const turns = useRef(0);
  useEffect(
    () => () => {
      turns.current += 1;
    },
    [],
  );

  async function go(target: number) {
    const turn = ++turns.current;
    const from = window.location.href;
    const wanted = Math.min(Math.max(1, target), pageCount);
    if (
      !(await load(standingsChunk(wanted))) ||
      turn !== turns.current ||
      window.location.href !== from
    )
      return;
    window.history.pushState(null, "", pageHref(wanted));
  }

  /** For the pager's wrapper, in the capture phase: turns pages here instead of loading them. */
  function onPagerClick(event: MouseEvent<HTMLElement>) {
    const link = (event.target as HTMLElement).closest("a");
    if (
      !link ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    // Stopped here too, as Next's Link navigates even when the event is already prevented.
    event.preventDefault();
    event.stopPropagation();
    void go(Number(new URL(link.href).searchParams.get("page") ?? 1));
  }

  /** The pager's "go to page" form. */
  function onPagerSubmit(event: FormEvent<HTMLElement>) {
    event.preventDefault();
    event.stopPropagation();
    const form = event.target as HTMLFormElement;
    const typed = Math.floor(Number(new FormData(form).get("page")));
    form.reset();
    if (typed >= 1) void go(typed);
  }

  const chunk = chunks[shownChunk];
  const start = (page - 1) * PAGE_SIZE - shownChunk * STANDINGS_CHUNK;
  return {
    page,
    pageCount,
    /** The page's rows; undefined while they load or when they couldn't be. */
    shown: chunk?.slice(start, start + PAGE_SIZE),
    failed,
    pageHref,
    onPagerClick,
    onPagerSubmit,
  };
}
