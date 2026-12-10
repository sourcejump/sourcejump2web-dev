"use client";
// The banner at the top of a player's profile card: the background they chose (or their featured map's cover),
// with a settings menu for its owner. Choosing "Profile background" edits it in place: find a map, pick one of
// its pictures, drag and zoom it in the banner itself, then save.
import {
  Image as PhotoIcon,
  Search,
  Settings,
  SlidersHorizontal,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  createContext,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { api, failureMessage, type Schemas } from "@/api/client";
import {
  Backdrop,
  CENTRED,
  dragPlacement,
  PLACEMENT_LIMITS,
  type Placement,
} from "@/ui/Backdrop";
import { Button } from "@/ui/Button";
import { Label } from "@/ui/Card";
import { classNames } from "@/ui/classNames";
import { Input } from "@/ui/Input";
import { Link } from "@/ui/Link";
import { Menu, MenuItem } from "@/ui/Menu";
import { EditDetailsDialog } from "./EditDetails";

type MapImage = Schemas["MapImage"];
type BackgroundMap = Schemas["BackgroundMap"];

/** Map pictures are stored at 16:9 (`api/…/maps/image.rs`). */
const PICTURE_ASPECT = 16 / 9;
/** How long typing must pause before the search is sent. */
const PAUSE_MS = 200;

const FeaturedMap = createContext<string | undefined>(undefined);

interface Draft {
  map: string;
  /** The chosen map's pictures, to pick between; just the saved one until the map is searched again. */
  images: MapImage[];
  image?: MapImage;
  placement: Placement;
}

export function BackgroundHeader({
  steamid,
  background,
  defaultMap,
  defaultImage,
  settings,
  children,
}: {
  steamid: string;
  background: Schemas["ProfileBackground"] | null | undefined;
  /** Shown when no background is chosen: the player's strongest map and its cover. */
  defaultMap?: string;
  defaultImage?: MapImage;
  /** Given only to the profile's owner, who may change the background and their setup. */
  settings?: {
    player: Schemas["PlayerProfile"];
    countries: { code: string; name: string }[];
  };
  /** The avatar, name, links and view switch. */
  children: ReactNode;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editingSetup, setEditingSetup] = useState(false);
  const editing = draft !== null;
  const shown = editing
    ? draft.image && { image: draft.image, placement: draft.placement }
    : background
      ? { image: background.image, placement: background }
      : defaultImage && {
          image: defaultImage,
          placement: { ...CENTRED, y: defaultImage.focus },
        };
  const featured = editing
    ? draft.map || undefined
    : (background?.map ?? defaultMap);

  function startEditing() {
    setDraft(
      background
        ? {
            map: background.map,
            images: [background.image],
            image: background.image,
            placement: {
              x: background.x,
              y: background.y,
              zoom: background.zoom,
            },
          }
        : { map: "", images: [], placement: CENTRED },
    );
  }

  return (
    <>
      <Frame
        image={shown?.image}
        placement={shown?.placement ?? CENTRED}
        editing={editing}
        onMove={(placement) =>
          setDraft((old) => (old ? { ...old, placement } : old))
        }
      >
        {settings && !editing && (
          <div className="absolute top-3 right-4 z-10 sm:right-5">
            <Menu
              label="Profile settings"
              align="end"
              trigger={<Settings aria-hidden className="size-4" />}
              triggerClassName="border-border bg-bg/85 hover:border-border-strong grid size-9 place-items-center rounded-lg border"
            >
              <MenuItem onClick={startEditing}>
                <PhotoIcon aria-hidden /> Profile background
              </MenuItem>
              <MenuItem onClick={() => setEditingSetup(true)}>
                <SlidersHorizontal aria-hidden /> Setup and peripherals
              </MenuItem>
            </Menu>
          </div>
        )}
        <FeaturedMap value={featured}>{children}</FeaturedMap>
      </Frame>
      {draft && (
        <Editor
          steamid={steamid}
          draft={draft}
          onChange={setDraft}
          hadOne={Boolean(background)}
          onDone={() => setDraft(null)}
        />
      )}
      {settings && editingSetup && (
        <EditDetailsDialog
          player={settings.player}
          countries={settings.countries}
          staff={false}
          onClose={() => setEditingSetup(false)}
        />
      )}
    </>
  );
}

/** The map behind the banner, under the player's name. */
export function FeaturedProfileMap() {
  const map = useContext(FeaturedMap);
  if (!map) return null;
  return (
    <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-2 text-xs">
      <span className="text-text-muted">Featured map</span>
      <Link
        href={`/maps/${encodeURIComponent(map)}`}
        className="hover:text-accent min-w-0 font-semibold wrap-anywhere"
      >
        {map}
      </Link>
    </div>
  );
}

/** The banner. While editing with a picture chosen, the picture moves under a drag, the wheel or the keys. */
function Frame({
  image,
  placement,
  editing,
  onMove,
  children,
}: {
  image: MapImage | undefined;
  placement: Placement;
  editing: boolean;
  onMove: (placement: Placement) => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLElement>(null);
  const dragFrom = useRef<{ x: number; y: number } | null>(null);
  // The wheel listener and drags read the newest placement, not the one from when they began.
  const latest = useRef(placement);
  useEffect(() => {
    latest.current = placement;
  });
  const movable = editing && image !== undefined;

  // Zooming with the wheel must stop the page scrolling, which needs a listener React's onWheel can't give.
  useEffect(() => {
    const element = box.current;
    if (!element || !movable) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      onMove({
        ...latest.current,
        zoom: clampZoom(latest.current.zoom - event.deltaY * 0.0015),
      });
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [movable, onMove]);

  function move(dx: number, dy: number) {
    const element = box.current;
    if (!element) return;
    onMove(
      dragPlacement(
        latest.current,
        dx,
        dy,
        element.clientWidth,
        element.clientHeight,
        PICTURE_ASPECT,
      ),
    );
  }

  const moving = movable
    ? {
        tabIndex: 0,
        "aria-label":
          "Background: drag it or use the arrow keys to move it; scroll or press + and − to zoom",
        onPointerDown: (event: PointerEvent<HTMLElement>) => {
          if ((event.target as HTMLElement).closest("a,button")) return;
          dragFrom.current = { x: event.clientX, y: event.clientY };
          event.currentTarget.setPointerCapture(event.pointerId);
        },
        onPointerMove: (event: PointerEvent) => {
          if (!dragFrom.current) return;
          move(
            event.clientX - dragFrom.current.x,
            event.clientY - dragFrom.current.y,
          );
          dragFrom.current = { x: event.clientX, y: event.clientY };
        },
        onPointerUp: () => (dragFrom.current = null),
        onPointerCancel: () => (dragFrom.current = null),
        onKeyDown: (event: KeyboardEvent) => {
          const step = event.shiftKey ? 40 : 8;
          const by: Partial<Record<string, [number, number]>> = {
            ArrowLeft: [step, 0],
            ArrowRight: [-step, 0],
            ArrowUp: [0, step],
            ArrowDown: [0, -step],
          };
          const arrow = by[event.key];
          if (arrow) {
            event.preventDefault();
            move(arrow[0], arrow[1]);
          } else if (["+", "=", "-"].includes(event.key)) {
            event.preventDefault();
            const zoom = latest.current.zoom + (event.key === "-" ? -0.1 : 0.1);
            onMove({ ...latest.current, zoom: clampZoom(zoom) });
          }
        },
      }
    : {};

  return (
    <header
      ref={box}
      {...moving}
      className={classNames(
        "relative isolate flex min-h-44 flex-col sm:min-h-48",
        editing && "ring-border-strong ring-2 ring-inset",
        movable &&
          "ring-accent focus-visible:outline-accent cursor-grab touch-none select-none focus-visible:outline-2 focus-visible:-outline-offset-4 active:cursor-grabbing",
      )}
    >
      {image && (
        <Backdrop
          key={image.id}
          src={image.url}
          placement={placement}
          className="motion-enter -z-10"
        />
      )}
      {children}
      {movable && (
        <span className="bg-bg/80 text-text-muted motion-enter pointer-events-none absolute top-3 right-4 rounded-md px-2 py-1 text-xs sm:right-5">
          Drag to move · scroll to zoom
        </span>
      )}
    </header>
  );
}

function clampZoom(zoom: number) {
  return Math.min(
    PLACEMENT_LIMITS.maxZoom,
    Math.max(PLACEMENT_LIMITS.minZoom, zoom),
  );
}

/** Under the banner while its owner edits: the map, its picture and the zoom, then save or cancel. */
function Editor({
  steamid,
  draft,
  onChange,
  hadOne,
  onDone,
}: {
  steamid: string;
  draft: Draft;
  onChange: (draft: Draft) => void;
  hadOne: boolean;
  onDone: () => void;
}) {
  const router = useRouter();
  const [choosingMap, setChoosingMap] = useState(!draft.map);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  async function send(
    request: () => Promise<{ error?: { error: string }; response: Response }>,
    fallback: string,
  ) {
    setBusy(true);
    setProblem(undefined);
    const result = await request().catch(() => undefined);
    setBusy(false);
    if (!result?.response.ok) {
      setProblem(failureMessage(result?.error, fallback));
      return;
    }
    router.refresh();
    onDone();
  }

  const save = () => {
    const image = draft.image;
    if (!image) return;
    void send(
      () =>
        api.PUT("/v1/players/{player}/background", {
          params: { path: { player: steamid } },
          body: { image_id: image.id, ...draft.placement },
        }),
      "The background couldn't be saved. Try again.",
    );
  };
  const remove = () =>
    void send(
      () =>
        api.DELETE("/v1/players/{player}/background", {
          params: { path: { player: steamid } },
          body: {},
        }),
      "The background couldn't be removed. Try again.",
    );

  return (
    <div className="border-border motion-enter flex flex-col gap-4 border-t p-4 sm:p-5">
      {choosingMap ? (
        <MapSearch
          onPick={(map) => {
            onChange({
              map: map.name,
              images: map.images,
              image: map.images[0],
              placement: CENTRED,
            });
            setChoosingMap(false);
          }}
        />
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="flex flex-col gap-0.5">
              <Label>Map</Label>
              <span className="font-bold">{draft.map}</span>
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setChoosingMap(true)}
            >
              Another map
            </Button>
          </div>
          {draft.images.length > 1 && (
            <div className="flex flex-col gap-2">
              <Label>Picture</Label>
              <div
                role="radiogroup"
                aria-label="Picture"
                className="flex flex-wrap gap-2"
              >
                {draft.images.map((image, i) => (
                  <button
                    key={image.id}
                    type="button"
                    role="radio"
                    aria-checked={image.id === draft.image?.id}
                    aria-label={`Picture ${i + 1}`}
                    onClick={() =>
                      onChange({ ...draft, image, placement: CENTRED })
                    }
                    className={classNames(
                      "focus-visible:outline-accent w-28 overflow-hidden rounded-md border-2 transition-colors duration-(--duration-fast) focus-visible:outline-2",
                      image.id === draft.image?.id
                        ? "border-accent"
                        : "hover:border-border-strong border-transparent",
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={image.thumbnail_url}
                      alt=""
                      className="aspect-video w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-col gap-2">
            <Label>Zoom</Label>
            <div className="flex max-w-sm items-center gap-2">
              <ZoomOut aria-hidden className="text-text-subtle size-4" />
              <input
                type="range"
                aria-label="Zoom"
                min={PLACEMENT_LIMITS.minZoom}
                max={PLACEMENT_LIMITS.maxZoom}
                step={0.01}
                value={draft.placement.zoom}
                onChange={(event) =>
                  onChange({
                    ...draft,
                    placement: {
                      ...draft.placement,
                      zoom: Number(event.target.value),
                    },
                  })
                }
                className="accent-accent grow"
              />
              <ZoomIn aria-hidden className="text-text-subtle size-4" />
            </div>
            <p className="text-text-muted text-sm">
              Drag the picture in the header to move it. Phones show a narrower
              part around the same spot.
            </p>
          </div>
        </>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {hadOne && (
          <Button variant="ghost" onClick={remove} disabled={busy}>
            <Trash2 aria-hidden />
            Remove background
          </Button>
        )}
        {problem && (
          <span className="text-danger motion-enter text-sm" role="status">
            {problem}
          </span>
        )}
        <span className="grow" />
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button
          variant="primary"
          onClick={save}
          disabled={busy || !draft.image}
        >
          {busy ? "Saving…" : "Save"}
        </Button>
      </div>
    </div>
  );
}

/** Maps with pictures, found as the name is typed, each shown by its cover. */
function MapSearch({ onPick }: { onPick: (map: BackgroundMap) => void }) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ q: string; maps: BackgroundMap[] }>();
  const q = query.trim();

  useEffect(() => {
    if (!q) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      api
        .GET("/v1/backgrounds/maps", {
          params: { query: { q } },
          signal: abort.signal,
        })
        .then((result) => result.data && setFound({ q, maps: result.data }))
        .catch(() => {});
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [q]);

  const maps = q && found ? found.maps : [];
  return (
    <div className="flex flex-col gap-2">
      <Label>Map</Label>
      <Input
        icon={Search}
        placeholder="Type a map's name"
        aria-label="Map name"
        value={query}
        // The editor opens on this field when there's no map yet, so typing can start at once.
        autoFocus
        onChange={(event) => setQuery(event.target.value)}
      />
      {q && found?.q === q && maps.length === 0 && (
        <p className="text-text-muted text-sm">
          No map with pictures is called that.
        </p>
      )}
      {maps.length > 0 && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {maps.map((map, i) => (
            <li
              key={map.name}
              className="motion-enter"
              style={{ ["--motion-delay" as string]: `${i * 30}ms` }}
            >
              <button
                type="button"
                onClick={() => onPick(map)}
                className="border-border focus-visible:outline-accent motion-lift block w-full overflow-hidden rounded-md border text-left focus-visible:outline-2"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={map.images[0]?.thumbnail_url}
                  alt=""
                  className="aspect-video w-full object-cover"
                />
                <span className="block truncate px-2 py-1 text-sm">
                  {map.name}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
