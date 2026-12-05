import { cache } from "react";
import { api } from "@/api/client";

export const getPlayerShowcase = cache(async (steamid: string) => {
  const result = await api
    .GET("/v1/players/{player}/showcase", {
      params: { path: { player: steamid } },
    })
    .catch(() => undefined);
  return result?.data;
});
