"use client";

import { Search } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { api, failureMessage, type Schemas } from "@/api/client";
import { MapImage } from "@/features/maps/MapImage";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Input } from "@/ui/Input";

type Background = Schemas["ProfileBackground"];

export function ProfileBackgroundSettings({
  steamid,
  background,
  onSave,
  onClose,
}: {
  steamid: string;
  background: Background | null;
  onSave: (background: Background | null) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [maps, setMaps] = useState<Schemas["MapSummary"][]>([]);
  const [gallery, setGallery] = useState<Schemas["MapDetail"]>();
  const [picked, setPicked] = useState<Background | null>(background);
  const [looking, setLooking] = useState(false);
  const [searched, setSearched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const searchVersion = useRef(0);
  const changed = picked?.image.id !== background?.image.id;

  function close() {
    if (saving) return;
    searchVersion.current++;
    setLooking(false);
    onClose();
  }

  async function search(event: FormEvent) {
    event.preventDefault();
    const name = query.trim().toLowerCase().replace(/\s+/g, "_");
    if (!name || looking) return;
    const version = ++searchVersion.current;
    setLooking(true);
    setError(undefined);
    setMaps([]);
    setGallery(undefined);
    const [exact, matches] = await Promise.all([
      api
        .GET("/v1/maps/{map}", { params: { path: { map: name } } })
        .catch(() => undefined),
      api
        .GET("/v1/maps", { params: { query: { q: name, limit: 8 } } })
        .catch(() => undefined),
    ]);
    if (searchVersion.current !== version) return;
    setGallery(exact?.data?.images.length ? exact.data : undefined);
    setMaps(
      (matches?.data?.maps ?? []).filter(
        (map) => map.image && map.name !== exact?.data?.name,
      ),
    );
    if (!matches?.data && !exact?.data)
      setError("The map search couldn't be loaded. Try again.");
    setSearched(true);
    setLooking(false);
  }

  async function openGallery(name: string) {
    const version = ++searchVersion.current;
    setError(undefined);
    setLooking(true);
    const result = await api
      .GET("/v1/maps/{map}", { params: { path: { map: name } } })
      .catch(() => undefined);
    if (searchVersion.current !== version) return;
    if (result?.data?.images.length) setGallery(result.data);
    else setError("Screenshots for that map couldn't be loaded.");
    setLooking(false);
  }

  async function save() {
    if (!changed || saving) return;
    setError(undefined);
    setSaving(true);
    const result = await api
      .PUT("/v1/players/{player}/background", {
        params: { path: { player: steamid } },
        body: { image_id: picked?.image.id ?? null },
      })
      .catch(() => undefined);
    setSaving(false);
    if (!result?.response.ok) {
      setError(
        failureMessage(
          result?.error,
          "The background couldn't be saved. Try again.",
        ),
      );
      return;
    }
    onSave(picked);
    searchVersion.current++;
    setLooking(false);
    onClose();
  }

  return (
    <Dialog
      open
      onClose={close}
      title="Profile background"
      footer={
        <>
          <Button variant="ghost" disabled={saving} onClick={close}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={save}
            disabled={!changed || saving || looking}
          >
            {saving ? "Saving…" : "Save background"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-text-muted text-sm">
          Choose any map screenshot in the gallery. You don&apos;t need a time
          on the map.
        </p>
        <form onSubmit={search} className="flex min-w-0 gap-2">
          <Input
            aria-label="Find a map"
            data-autofocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={64}
            placeholder="Search map name"
            className="min-w-0 flex-1"
          />
          <Button type="submit" disabled={!query.trim() || looking}>
            <Search aria-hidden /> Search
          </Button>
        </form>
        {looking && (
          <p role="status" className="text-text-muted text-sm">
            Loading maps…
          </p>
        )}
        {gallery && (
          <div className="flex flex-col gap-2">
            <h3 className="font-semibold wrap-anywhere">{gallery.name}</h3>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {gallery.images.map((image, index) => (
                <li key={image.id} className="min-w-0">
                  <button
                    type="button"
                    aria-label={`Screenshot ${index + 1} of ${gallery.name}`}
                    aria-pressed={picked?.image.id === image.id}
                    onClick={() => setPicked({ map: gallery.name, image })}
                    className="aria-pressed:ring-accent hover:ring-border-strong block w-full overflow-hidden rounded-md hover:ring-2 aria-pressed:ring-2"
                  >
                    <MapImage image={image} size="card" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {maps.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {maps.map((map) => (
              <li key={map.name} className="min-w-0">
                <Button
                  size="sm"
                  disabled={looking}
                  onClick={() => openGallery(map.name)}
                  className="max-w-full wrap-anywhere whitespace-normal"
                >
                  {map.name}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {searched && !looking && !error && !gallery && maps.length === 0 && (
          <p className="text-text-muted text-sm">
            No matching maps with screenshots. Try the full map name.
          </p>
        )}
        <div className="border-border flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <span className="text-text-muted min-w-0 text-sm wrap-anywhere">
            {picked ? `Selected: ${picked.map}` : "Default background"}
          </span>
          {picked && (
            <Button
              size="sm"
              variant="ghost"
              disabled={saving}
              onClick={() => setPicked(null)}
            >
              Use default
            </Button>
          )}
        </div>
        {error && (
          <p role="alert" className="text-danger text-sm">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
