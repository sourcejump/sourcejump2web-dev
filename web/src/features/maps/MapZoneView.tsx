"use client";
// Public 3D zones load on demand, then release the viewer when hidden.
import { Box, EyeOff } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { api, type Schemas } from "@/api/client";
import { Button } from "@/ui/Button";

const ZoneEditor = lazy(() =>
  import("@/features/staff/maps/ZoneEditor").then(({ ZoneEditor }) => ({
    default: ZoneEditor,
  })),
);

type State =
  | { kind: "closed" | "loading" | "failed" | "empty" }
  | { kind: "ready"; zones: Schemas["Zone"][] };

export function MapZoneView({
  map,
  cover,
  viewerFile,
  tracks,
}: {
  map: string;
  cover?: Schemas["MapImage"];
  viewerFile: Schemas["ViewerFile"];
  tracks: number[];
}) {
  const [state, setState] = useState<State>({ kind: "closed" });
  const request = useRef<AbortController>(null);
  const showButton = useRef<HTMLButtonElement>(null);
  const hideButton = useRef<HTMLButtonElement>(null);

  useEffect(() => () => request.current?.abort(), []);

  async function show() {
    request.current?.abort();
    const load = new AbortController();
    request.current = load;
    setState({ kind: "loading" });
    requestAnimationFrame(() =>
      hideButton.current?.focus({ preventScroll: true }),
    );
    try {
      const { data, response } = await api.GET("/v1/maps/{map}/zones", {
        params: { path: { map } },
        signal: load.signal,
      });
      if (load.signal.aborted) return;
      if (data?.length) setState({ kind: "ready", zones: data });
      else
        setState({
          kind: data || response.status === 404 ? "empty" : "failed",
        });
    } catch {
      if (!load.signal.aborted) setState({ kind: "failed" });
    }
  }

  function hide() {
    request.current?.abort();
    setState({ kind: "closed" });
    requestAnimationFrame(() =>
      showButton.current?.focus({ preventScroll: true }),
    );
  }

  if (state.kind === "closed") {
    return (
      <section
        aria-label="3D zones"
        className="border-border bg-surface relative isolate grid min-h-44 place-items-center overflow-hidden rounded-xl border p-5 sm:min-h-60"
      >
        {cover && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={cover.thumbnail_url}
              alt=""
              className="absolute inset-0 size-full scale-105 object-cover blur-sm"
              style={{ objectPosition: `center ${cover.focus}%` }}
            />
            <div aria-hidden className="bg-bg/70 absolute inset-0" />
          </>
        )}
        <div className="relative grid justify-items-center gap-2 text-center">
          <Button
            ref={showButton}
            variant="primary"
            onClick={() => void show()}
          >
            <Box aria-hidden />
            Show zones in 3D
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="3D zones" className="grid min-w-0 gap-2">
      <div className="flex justify-end">
        <Button ref={hideButton} onClick={hide}>
          <EyeOff aria-hidden />
          Hide zones
        </Button>
      </div>
      {state.kind === "ready" ? (
        <Suspense fallback={<Loading />}>
          <ZoneEditor
            map={map}
            zones={state.zones}
            edit={null}
            viewerFile={viewerFile}
            tracks={tracks}
          />
        </Suspense>
      ) : state.kind === "loading" ? (
        <Loading />
      ) : (
        <div className="border-border bg-surface rounded-xl border p-4">
          <p role="status" className="text-text-muted">
            {state.kind === "empty"
              ? "SourceJump has no published zones for this map yet."
              : "The zones couldn’t be loaded."}
          </p>
          {state.kind === "failed" && (
            <Button className="mt-3" size="sm" onClick={() => void show()}>
              Try again
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

function Loading() {
  return (
    <p
      role="status"
      style={{
        aspectRatio: "2.2 / 1",
        minHeight: "12rem",
        maxHeight: "min(65vh, 35rem)",
      }}
      className="border-border bg-surface text-text-muted grid place-items-center rounded-xl border p-5"
    >
      Loading 3D zones…
    </p>
  );
}
