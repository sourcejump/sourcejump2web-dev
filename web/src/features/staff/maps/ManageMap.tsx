import {
  Box,
  CalendarDays,
  History,
  Images,
  Layers,
  ListOrdered,
  Text,
} from "lucide-react";
import { api, type Schemas } from "@/api/client";
import { signedInPlayer } from "@/features/auth/signedInPlayer";
import { trackName } from "@/features/runs/time";
import { Badge } from "@/ui/Badge";
import { DividedList } from "@/ui/Divided";
import { EntryList } from "../EntryList";
import { ManagementHeader, ManagementSection } from "../ManagementSection";
import { ReadFailure } from "../ReadFailure";
import { readAsStaff, type StaffRead } from "../staffApi";
import { DescriptionForm } from "./DescriptionForm";
import { ImagesCard } from "./ImagesCard";
import { ReleaseForm } from "./ReleaseForm";
import { TierPicker } from "./TierPicker";
import { ViewerFileCard } from "./ViewerFileCard";
import { ZoneSets } from "./ZoneSets";
import { getStaffMap } from "./staffMap";
import { zoneTypes } from "./zones";

export async function ManageMap({ name }: { name: string }) {
  const [result, log, me] = await Promise.all([
    getStaffMap(name),
    readAsStaff((headers) =>
      api.GET("/v1/staff/maps/{map}/log", {
        params: { path: { map: name } },
        headers,
      }),
    ),
    signedInPlayer(),
  ]);
  if (!("data" in result)) return <ReadFailure failure={result} />;
  return (
    <MapManagement
      map={result.data}
      log={log}
      mayManageMaps={me?.privileges.includes("manage_maps") ?? false}
      mayManageZones={me?.privileges.includes("manage_zones") ?? false}
    />
  );
}

export function MapManagement({
  map,
  log,
  mayManageMaps,
  mayManageZones,
  editorHref,
}: {
  map: Schemas["StaffMap"];
  log: StaffRead<Schemas["LogEntries"]>;
  mayManageMaps: boolean;
  mayManageZones: boolean;
  editorHref?: string;
}) {
  const latest = map.zone_sets[0];
  const showViewerFile = mayManageMaps || mayManageZones;
  const showMetadata = mayManageMaps && map.known;

  return (
    <div className="@container flex flex-col gap-4">
      <ManagementHeader
        title="Map management"
        identity={<code className="font-mono">{map.name}</code>}
        status={
          <>
            <Badge tone={latest ? "success" : "warning"}>
              {latest
                ? `Zones v${latest.version} in force`
                : "No published zones"}
            </Badge>
            {!map.has_runs && <Badge tone="neutral">No recorded runs</Badge>}
          </>
        }
      />

      <div
        className={
          showViewerFile
            ? "grid items-start gap-4 @4xl:grid-cols-2"
            : "grid gap-4"
        }
      >
        <ManagementSection
          id="map-tracks"
          icon={ListOrdered}
          title="Tracks and tiers"
          hint={
            map.tier_count == null
              ? "Tiers are available once a tier policy is published."
              : "Picking a tier saves it immediately."
          }
        >
          {map.tracks.length === 0 ? (
            <p className="text-text-muted text-sm">
              No tracks have been recorded or zoned.
            </p>
          ) : (
            <DividedList as="ul">
              {map.tracks.map((track) => (
                <li
                  key={track.track}
                  className="flex min-w-0 flex-col gap-2 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">
                      {trackName(track.track)}
                    </span>
                    <ZoneBadges
                      zones={zoneTypes(latest?.zones ?? [], track.track)}
                    />
                    {!showMetadata && track.tier != null && (
                      <Badge>Tier {track.tier}</Badge>
                    )}
                  </div>
                  {showMetadata && map.tier_count != null && (
                    <TierPicker
                      map={map.name}
                      track={track}
                      tierCount={map.tier_count}
                    />
                  )}
                </li>
              ))}
            </DividedList>
          )}
        </ManagementSection>
        {showViewerFile && (
          <ManagementSection
            id="map-viewer"
            icon={Box}
            title="3D map file"
            hint="Used by the replay viewer and the zone editor. The browser packs the BSP before uploading it."
          >
            <ViewerFileCard map={map.name} viewerFile={map.viewer_file} />
          </ManagementSection>
        )}
      </div>

      {mayManageZones && (
        <ManagementSection
          id="map-zones"
          icon={Layers}
          title="Zone sets"
          hint="Servers load the latest published set on map start. Runs require zones."
        >
          <ZoneSets
            map={map.name}
            versions={map.zone_sets}
            editorHref={editorHref}
          />
        </ManagementSection>
      )}

      {showMetadata && (
        <>
          <ManagementSection
            id="map-images"
            icon={Images}
            title="Images"
            hint="The first image is used for the banner and map cards. Add up to 10."
          >
            <ImagesCard map={map.name} images={map.images} />
          </ManagementSection>
          <div className="grid gap-4 @4xl:grid-cols-2">
            <ManagementSection
              id="map-description"
              icon={Text}
              title="Description"
              hint="Plain text shown on the public map page."
            >
              <DescriptionForm map={map.name} description={map.description} />
            </ManagementSection>
            <ManagementSection
              id="map-release"
              icon={CalendarDays}
              title="Release and credits"
              hint="Give as much of the date as is known."
            >
              <ReleaseForm
                map={map.name}
                released={map.released}
                mapper={map.mapper}
              />
            </ManagementSection>
          </div>
        </>
      )}

      <ManagementSection
        id="map-log"
        icon={History}
        title="Staff log"
        hint="Changes to tiers, media, map details, zones and map lists."
      >
        {"data" in log ? (
          <EntryList
            key={log.data.entries[0]?.id ?? 0}
            about={{ map: map.name }}
            first={log.data}
            empty="No staff action has been taken on this map."
          />
        ) : (
          <ReadFailure failure={log} />
        )}
      </ManagementSection>
    </div>
  );
}

function ZoneBadges({ zones }: { zones: [string, number][] }) {
  if (zones.length === 0) return <Badge tone="warning">No zones</Badge>;
  return zones.map(([type, count]) => (
    <Badge
      key={type}
      tone={
        type === "start" ? "success" : type === "end" ? "danger" : undefined
      }
    >
      {count > 1 ? `${type} ×${count}` : type}
    </Badge>
  ));
}
