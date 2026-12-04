// The public Zones view starts with a preview and loads its scene on request.
import { notFound } from "next/navigation";
import { Card } from "@/ui/Card";
import { getMap } from "./mapDetail";
import { MapZoneView } from "./MapZoneView";

export async function MapZones({ name }: { name: string }) {
  const result = await getMap(name);
  if (result?.response.status === 404 || result?.response.status === 422) {
    notFound();
  }
  const map = result?.data;
  if (!map) {
    return <p>The map couldn&apos;t be loaded. Try again in a moment.</p>;
  }
  if (!map.viewer_file) {
    return (
      <Card className="text-text-muted">This map has no 3D map file yet.</Card>
    );
  }

  const file = map.viewer_file;
  const viewerFile =
    process.env.SJ_PREVIEW_VIEWER_ASSETS === "1"
      ? {
          ...file,
          url: previewAsset(file.url),
          stock_content_url: previewAsset(file.stock_content_url),
        }
      : file;

  return (
    <MapZoneView
      map={map.name}
      cover={map.images[0]}
      viewerFile={viewerFile}
      tracks={map.tracks.map((track) => track.track)}
    />
  );
}

function previewAsset(value: string) {
  const url = URL.parse(value);
  return url?.origin === "https://files.sourcejump.net"
    ? `/v1/preview-assets${url.pathname}`
    : value;
}
