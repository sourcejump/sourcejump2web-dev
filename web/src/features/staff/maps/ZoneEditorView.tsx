import { ArrowLeft, Box } from "lucide-react";
import { type Schemas } from "@/api/client";
import { signedInPlayer } from "@/features/auth/signedInPlayer";
import { Badge } from "@/ui/Badge";
import { ButtonLink } from "@/ui/Button";
import { Card } from "@/ui/Card";
import { ManagementHeader } from "../ManagementSection";
import { ReadFailure } from "../ReadFailure";
import { getStaffMap } from "./staffMap";
import { ZoneEditor } from "./ZoneEditor";

export async function ZoneEditorView({ name }: { name: string }) {
  const [result, me] = await Promise.all([getStaffMap(name), signedInPlayer()]);
  if (!("data" in result)) return <ReadFailure failure={result} />;

  if (!me?.privileges.includes("manage_zones")) {
    return (
      <Card className="text-sm">
        Editing zones needs the manage zones privilege.
      </Card>
    );
  }
  return <ZoneManagement map={result.data} />;
}

export function ZoneManagement({
  map,
  manageHref = `/maps/${encodeURIComponent(map.name)}/manage`,
}: {
  map: Schemas["StaffMap"];
  manageHref?: string;
}) {
  const latest = map.zone_sets[0];
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <ButtonLink
        href={manageHref}
        size="sm"
        variant="ghost"
        className="self-start"
      >
        <ArrowLeft aria-hidden /> Map management
      </ButtonLink>
      <ManagementHeader
        title="Zone editor"
        identity={<code className="font-mono">{map.name}</code>}
        status={
          latest ? (
            <Badge>Editing from v{latest.version}</Badge>
          ) : (
            <Badge tone="warning">First zone set</Badge>
          )
        }
      />
      {map.viewer_file ? (
        <ZoneEditor
          map={map.name}
          zones={latest?.zones ?? []}
          edit={{ basedOn: latest?.version ?? null }}
          viewerFile={map.viewer_file}
          tracks={map.tracks.map((track) => track.track)}
        />
      ) : (
        <Card className="flex flex-col items-start gap-3">
          <Box aria-hidden className="text-accent size-5" />
          <h3 className="font-display font-bold">3D map file required</h3>
          <p className="text-text-muted text-sm">
            Upload the map file before drawing zones in 3D. You can also publish
            a shavit zones file from map management.
          </p>
          <ButtonLink href={`${manageHref}#map-viewer`} size="sm">
            Go to 3D map file
          </ButtonLink>
        </Card>
      )}
    </div>
  );
}
