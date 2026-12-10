// A map's badges and sets with the viewer's standing, read on the server with the request's session: once per
// request, as the header (whether to offer the Badges view), the map's strip and that view all use it.
import { cache } from "react";
import { api, type Schemas } from "@/api/client";
import { sessionHeaders } from "@/features/auth/signedInPlayer";

/** Undefined when the API can't be reached: the map page shows without its badges. */
export const getMapBadges = cache(
  async (name: string): Promise<Schemas["MapBadges"] | undefined> => {
    const headers = (await sessionHeaders()) ?? undefined;
    const result = await api
      .GET("/v1/maps/{map}/badges", {
        params: { path: { map: name } },
        headers,
      })
      .catch(() => undefined);
    return result?.data;
  },
);
