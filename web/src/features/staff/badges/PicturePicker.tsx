"use client";
// Choosing a badge's picture in the editor: its frame, material and background, and its emblem from the
// library, from an upload, or cropped from one of a map's pictures. The API draws the picture; the editor
// shows its preview (`usePicturePreview`). Uploads and crops join the library for every badge to use.
import { ImageUp, Search } from "lucide-react";
import {
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useEffect,
  useRef,
  useState,
} from "react";
import { api, failureMessage, type Schemas } from "@/api/client";
import { Button } from "@/ui/Button";
import { classNames } from "@/ui/classNames";
import { Input } from "@/ui/Input";
import { Segmented } from "@/ui/Segmented";
import { MapPicker } from "./MapPicker";

type Picture = Schemas["Picture"];
type Emblem = Schemas["Emblem"];
export type ArtOptions = Schemas["ArtOptions"];

/** How long typing or a change must pause before the API is asked. */
const PAUSE_MS = 100;
/** As the API's limits (`badges/art/emblem.rs`). */
const UPLOAD_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const MIN_CROP = 256;
/** A map picture's stored size, which crops are measured in. */
const PICTURE = { width: 1920, height: 1080 };

/** The frames, materials and backgrounds to pick from, loaded once the editor opens. */
export function useArtOptions(open: boolean): ArtOptions | undefined {
  const [options, setOptions] = useState<ArtOptions>();
  useEffect(() => {
    if (!open || options) return;
    api
      .GET("/v1/staff/badges/art")
      .then((result) => result.data && setOptions(result.data))
      .catch(() => {});
  }, [open, options]);
  return options;
}

/** A preview of `picture`, drawn by the API once changes pause, as an object URL; an older one never wins. */
export function usePicturePreview(picture: Picture | undefined): {
  url?: string;
  failed: boolean;
} {
  const [preview, setPreview] = useState<{ url?: string; failed: boolean }>({
    failed: false,
  });
  const key = picture ? JSON.stringify(picture) : "";
  useEffect(() => {
    if (!key) return;
    const asked = JSON.parse(key) as Picture;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      api
        .POST("/v1/staff/badges/art/preview", {
          body: asked,
          parseAs: "blob",
          signal: abort.signal,
        })
        .then((result) => {
          if (result.data instanceof Blob) {
            const url = URL.createObjectURL(result.data);
            setPreview((old) => {
              if (old.url) URL.revokeObjectURL(old.url);
              return { url, failed: false };
            });
          } else setPreview((old) => ({ ...old, failed: true }));
        })
        .catch(() => {
          if (!abort.signal.aborted)
            setPreview((old) => ({ ...old, failed: true }));
        });
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [key]);
  return key ? preview : { failed: false };
}

/** The picture being built: frame, material and background always, the emblem once one is chosen. */
export type PictureDraft = Omit<Picture, "emblem"> & { emblem?: number };

export function PicturePicker({
  options,
  value,
  onChange,
}: {
  options: ArtOptions;
  value: PictureDraft;
  /** Takes updates as functions too: an upload finishing late mustn't undo choices made meanwhile. */
  onChange: Dispatch<SetStateAction<PictureDraft>>;
}) {
  const [source, setSource] = useState<"library" | "upload" | "map">("library");
  const [chosen, setChosen] = useState<Emblem>();

  function pickEmblem(emblem: Emblem) {
    setChosen(emblem);
    onChange((old) => ({ ...old, emblem: emblem.id }));
  }

  return (
    <div className="flex flex-col gap-4">
      <Group label="Frame">
        <Segmented
          label="Frame"
          value={value.frame}
          options={options.frames.map((frame) => ({
            value: frame.key,
            label: frame.name,
          }))}
          onChange={(frame) =>
            onChange((old) => ({ ...old, frame: frame as Picture["frame"] }))
          }
        />
      </Group>
      <Group label="Material">
        <div
          role="radiogroup"
          aria-label="Material"
          className="flex flex-wrap gap-1.5"
        >
          {options.materials.map((material) => (
            <button
              key={material.key}
              type="button"
              role="radio"
              aria-checked={value.material === material.key}
              onClick={() =>
                onChange((old) => ({ ...old, material: material.key }))
              }
              className={classNames(
                "focus-visible:outline-accent flex h-8 items-center gap-2 rounded-md border px-2.5 text-sm transition-colors duration-(--duration-fast) focus-visible:outline-2",
                value.material === material.key
                  ? "border-accent bg-accent-soft"
                  : "border-border hover:border-border-strong",
              )}
            >
              {/* The material's colour comes from the API, as data. */}
              <span
                aria-hidden
                className="size-3 rounded-full"
                style={{ backgroundColor: material.colour }}
              />
              {material.name}
              {material.rare && (
                <span className="text-warning text-xs">rare</span>
              )}
            </button>
          ))}
        </div>
      </Group>
      <Group label="Background">
        <Segmented
          label="Background"
          value={value.background}
          options={options.backgrounds.map((background) => ({
            value: background.key,
            label: background.name,
          }))}
          onChange={(background) =>
            onChange((old) => ({
              ...old,
              background: background as Picture["background"],
            }))
          }
        />
      </Group>
      <Group label="Emblem">
        <Segmented
          label="Emblem from"
          value={source}
          options={[
            { value: "library", label: "Library" },
            { value: "upload", label: "Upload" },
            { value: "map", label: "Map picture" },
          ]}
          onChange={(next) => setSource(next as typeof source)}
        />
        {source === "library" && (
          <Library selected={value.emblem} added={chosen} onPick={pickEmblem} />
        )}
        {source === "upload" && (
          <Upload
            onAdded={(emblem) => {
              pickEmblem(emblem);
              setSource("library");
            }}
          />
        )}
        {source === "map" && (
          <MapCrop
            onAdded={(emblem) => {
              pickEmblem(emblem);
              setSource("library");
            }}
          />
        )}
      </Group>
    </div>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-text-muted text-xs font-bold">{label}</span>
      {children}
    </div>
  );
}

/** The library, searched by name; the newest first without a search. */
function Library({
  selected,
  added,
  onPick,
}: {
  selected?: number;
  /** An emblem just added, shown even before the search finds it. */
  added?: Emblem;
  onPick: (emblem: Emblem) => void;
}) {
  const [query, setQuery] = useState("");
  const [emblems, setEmblems] = useState<Emblem[]>();
  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(() => {
      api
        .GET("/v1/staff/badges/emblems", {
          params: { query: { q: query.trim() } },
          signal: abort.signal,
        })
        .then((result) => result.data && setEmblems(result.data))
        .catch(() => {});
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query]);

  const shown =
    added && emblems && !emblems.some((emblem) => emblem.id === added.id)
      ? [added, ...emblems]
      : (emblems ?? []);
  return (
    <div className="flex flex-col gap-2">
      <Input
        icon={Search}
        size="sm"
        aria-label="Search emblems"
        placeholder="Search emblems"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {emblems && shown.length === 0 ? (
        <p className="text-text-muted text-sm">
          No emblem is called that. Upload one, or crop a map picture.
        </p>
      ) : (
        <ul
          role="radiogroup"
          aria-label="Emblem"
          className="grid max-h-56 grid-cols-6 gap-1.5 overflow-y-auto sm:grid-cols-8"
        >
          {shown.map((emblem) => (
            <li key={emblem.id}>
              <button
                type="button"
                role="radio"
                aria-checked={selected === emblem.id}
                aria-label={emblem.name}
                title={emblem.name}
                onClick={() => onPick(emblem)}
                className={classNames(
                  "focus-visible:outline-accent bg-bg block aspect-square w-full overflow-hidden rounded-md border p-1 transition-colors duration-(--duration-fast) focus-visible:outline-2",
                  selected === emblem.id
                    ? "border-accent"
                    : "border-border hover:border-border-strong",
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={emblem.url}
                  alt=""
                  className={classNames(
                    "size-full",
                    emblem.kind === "photo" ? "rounded-sm object-cover" : "",
                  )}
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A staff member's own picture, added to the library. */
function Upload({ onAdded }: { onAdded: (emblem: Emblem) => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const input = useRef<HTMLInputElement>(null);

  async function send(file: File) {
    if (!UPLOAD_TYPES.includes(file.type)) {
      setProblem("Choose a PNG, JPEG or WebP image.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setProblem("The image is over 4 MB.");
      return;
    }
    setBusy(true);
    setProblem(undefined);
    const result = await api
      .POST("/v1/staff/badges/emblems", {
        params: { query: { name: name.trim() } },
        // The schema types a binary body as a string; the file itself is what's sent.
        body: file as unknown as string,
        bodySerializer: (body) => body as unknown as BodyInit,
        headers: { "content-type": file.type },
      })
      .catch(() => undefined);
    setBusy(false);
    if (result?.data) onAdded(result.data);
    else
      setProblem(
        failureMessage(result?.error, "It couldn't be uploaded. Try again."),
      );
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-text-muted text-sm">
        A PNG, JPEG or WebP up to 4 MB, at least 128 pixels a side, on a
        transparent background or one plain colour. The background is removed
        and the picture recoloured to each badge&apos;s material.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          size="sm"
          aria-label="Emblem name"
          placeholder="Name, for finding it again"
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="min-w-48 grow"
        />
        <Button
          size="sm"
          disabled={!name.trim() || busy}
          onClick={() => input.current?.click()}
        >
          <ImageUp aria-hidden />
          {busy ? "Uploading…" : "Choose a picture"}
        </Button>
        <input
          ref={input}
          type="file"
          accept={UPLOAD_TYPES.join(",")}
          className="sr-only"
          tabIndex={-1}
          aria-label="Picture file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void send(file);
          }}
        />
      </div>
      {problem && (
        <p className="text-danger motion-enter text-sm" role="status">
          {problem}
        </p>
      )}
    </div>
  );
}

/** A square from one of a map's pictures, for a map badge: pick the map, the picture, then the square. */
function MapCrop({ onAdded }: { onAdded: (emblem: Emblem) => void }) {
  const [map, setMap] = useState<string>();
  const [images, setImages] = useState<Schemas["MapImage"][]>();
  const [image, setImage] = useState<Schemas["MapImage"]>();
  const [side, setSide] = useState(PICTURE.height);
  const [left, setLeft] = useState((PICTURE.width - PICTURE.height) / 2);
  const [top, setTop] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    if (!map) return;
    const abort = new AbortController();
    api
      .GET("/v1/maps/{map}", {
        params: { path: { map } },
        signal: abort.signal,
      })
      .then((result) => {
        const found = result.data?.images ?? [];
        setImages(found);
        setImage(found[0]);
      })
      .catch(() => {});
    return () => abort.abort();
  }, [map]);

  function resize(next: number) {
    setSide(next);
    setLeft((value) => Math.min(value, PICTURE.width - next));
    setTop((value) => Math.min(value, PICTURE.height - next));
  }

  async function add() {
    if (!image || !map) return;
    setBusy(true);
    setProblem(undefined);
    const result = await api
      .POST("/v1/staff/badges/emblems/map-crop", {
        body: { image_id: image.id, left, top, side, name: map },
      })
      .catch(() => undefined);
    setBusy(false);
    if (result?.data) onAdded(result.data);
    else
      setProblem(
        failureMessage(result?.error, "The crop couldn't be added. Try again."),
      );
  }

  const square = {
    left: `${(left / PICTURE.width) * 100}%`,
    top: `${(top / PICTURE.height) * 100}%`,
    width: `${(side / PICTURE.width) * 100}%`,
    height: `${(side / PICTURE.height) * 100}%`,
  };

  if (!map)
    return (
      <MapPicker
        label="Find a map"
        pickLabel="Pick"
        onPick={(picked) => setMap(picked.name)}
      />
    );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold">{map}</span>
        <Button
          variant="ghost"
          size="xs"
          onClick={() => {
            setMap(undefined);
            setImages(undefined);
            setImage(undefined);
          }}
        >
          Another map
        </Button>
      </div>
      {images && images.length === 0 && (
        <p className="text-text-muted text-sm">This map has no pictures yet.</p>
      )}
      {images && images.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {images.map((candidate) => (
            <button
              key={candidate.id}
              type="button"
              aria-pressed={candidate.id === image?.id}
              aria-label={`Picture ${images.indexOf(candidate) + 1}`}
              onClick={() => setImage(candidate)}
              className={classNames(
                "focus-visible:outline-accent w-20 overflow-hidden rounded-sm border focus-visible:outline-2",
                candidate.id === image?.id
                  ? "border-accent"
                  : "border-border hover:border-border-strong",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={candidate.thumbnail_url} alt="" className="w-full" />
            </button>
          ))}
        </div>
      )}
      {image && (
        <>
          <div className="relative overflow-hidden rounded-md">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image.thumbnail_url} alt="" className="block w-full" />
            {/* The square being cropped, outlined, with everything outside it dimmed by a wide shadow. */}
            <span
              aria-hidden
              className="absolute opacity-60"
              style={{ ...square, boxShadow: "0 0 0 9999px var(--color-bg)" }}
            />
            <span
              aria-hidden
              className="border-accent absolute border-2"
              style={square}
            />
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <Slider
              label="Size"
              min={MIN_CROP}
              max={PICTURE.height}
              value={side}
              onChange={resize}
            />
            <Slider
              label="Across"
              min={0}
              max={PICTURE.width - side}
              value={left}
              onChange={setLeft}
            />
            <Slider
              label="Down"
              min={0}
              max={PICTURE.height - side}
              value={top}
              onChange={setTop}
            />
          </div>
          <div className="flex items-center gap-3">
            <Button size="sm" disabled={busy} onClick={add}>
              {busy ? "Adding…" : "Use this square"}
            </Button>
            {problem && (
              <span className="text-danger text-sm" role="status">
                {problem}
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Slider({
  label,
  min,
  max,
  value,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-text-muted text-xs">{label}</span>
      <input
        type="range"
        min={min}
        max={Math.max(min, max)}
        step={8}
        value={value}
        disabled={max <= min}
        onChange={(event) => onChange(Number(event.target.value))}
        className="accent-accent"
      />
    </label>
  );
}
