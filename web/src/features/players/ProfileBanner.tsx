"use client";

import { Image as PhotoIcon, Settings, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useState } from "react";
import type { Schemas } from "@/api/client";
import { MapImage } from "@/features/maps/MapImage";
import { Link } from "@/ui/Link";
import { Menu, MenuItem } from "@/ui/Menu";
import { EditDetailsDialog } from "./EditDetails";
import { ProfileBackgroundSettings } from "./ProfileBackgroundSettings";

type Background = Schemas["ProfileBackground"];
const FeaturedMap = createContext<string | undefined>(undefined);

export function ProfileBanner({
  steamid,
  background,
  defaultMap,
  defaultImage,
  settings,
  children,
}: {
  steamid: string;
  background: Background | null;
  defaultMap?: string;
  defaultImage?: Schemas["MapImage"];
  settings?: {
    player: Schemas["PlayerProfile"];
    countries: { code: string; name: string }[];
  };
  children: ReactNode;
}) {
  const router = useRouter();
  const [panel, setPanel] = useState<"background" | "setup">();
  const [changed, setChanged] = useState<Background | null>();
  const selected = changed === undefined ? background : changed;
  const map = selected?.map ?? defaultMap;
  const cover = selected?.image ?? defaultImage;

  function save(next: Background | null) {
    setChanged(next);
    router.refresh();
  }

  return (
    <div className="relative isolate flex min-h-44 flex-col sm:min-h-48">
      {cover && (
        <>
          <MapImage
            image={cover}
            size="banner"
            priority
            className="absolute inset-0 -z-20"
          />
          <div
            aria-hidden
            className="from-bg via-bg/85 to-bg/20 pointer-events-none absolute inset-0 -z-10 bg-linear-to-r"
          />
          <div
            aria-hidden
            className="from-bg/35 to-bg/10 pointer-events-none absolute inset-0 -z-10 bg-linear-to-t via-transparent"
          />
        </>
      )}
      {settings && (
        <div className="absolute top-3 right-4 z-10 sm:right-5">
          <Menu
            label="Profile settings"
            align="end"
            trigger={<Settings aria-hidden className="size-4" />}
            triggerClassName="border-border bg-bg/85 hover:border-border-strong grid size-9 place-items-center rounded-lg border"
          >
            <MenuItem onClick={() => setPanel("background")}>
              <PhotoIcon aria-hidden /> Profile background
            </MenuItem>
            <MenuItem onClick={() => setPanel("setup")}>
              <SlidersHorizontal aria-hidden /> Setup and peripherals
            </MenuItem>
          </Menu>
        </div>
      )}
      <FeaturedMap value={map}>{children}</FeaturedMap>
      {settings && panel === "background" && (
        <ProfileBackgroundSettings
          steamid={steamid}
          background={selected}
          onSave={save}
          onClose={() => setPanel(undefined)}
        />
      )}
      {settings && panel === "setup" && (
        <EditDetailsDialog
          player={settings.player}
          countries={settings.countries}
          staff={false}
          onClose={() => setPanel(undefined)}
        />
      )}
    </div>
  );
}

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
