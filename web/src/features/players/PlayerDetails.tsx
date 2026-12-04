// The top of a player's profile: their setup as they describe it (mouse, DPI, sensitivity and so on), with a
// way to change it for the player themself and for staff who manage bans.
import { api, type Schemas } from "@/api/client";
import type { signedInPlayer } from "@/features/auth/signedInPlayer";
import { detailFields } from "./detailFields";
import { EditDetails } from "./EditDetails";

export async function PlayerDetails({
  player,
  me,
}: {
  player: Schemas["PlayerProfile"];
  me: Awaited<ReturnType<typeof signedInPlayer>>;
}) {
  const own = me?.steamid64 === player.steamid64;
  const staff = !own && (me?.privileges.includes("manage_bans") ?? false);
  const details = player.details;
  const shown = detailFields.filter(({ key }) => details?.[key] != null);
  if (shown.length === 0 && !own && !staff) return null;
  const countries = own || staff ? await countryOptions() : [];

  return (
    <section
      aria-label="Player setup"
      className="border-border @container border-t px-4 py-2.5 sm:px-5"
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Setup</h2>
        {(own || staff) && (
          <EditDetails
            player={player}
            countries={countries}
            staff={staff}
            hasDetails={shown.length > 0}
          />
        )}
      </div>
      {shown.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 @lg:grid-cols-4 @3xl:grid-cols-7">
          {shown.map(({ key, label }) => (
            <div key={key} className="min-w-0 space-y-0.5">
              <dt className="text-text-muted text-xs">{label}</dt>
              <dd className="text-text text-sm font-medium wrap-anywhere tabular-nums">
                {String(details?.[key])}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

/**
 * The countries the API accepts, named and sorted here on the server: the browser's own names can differ
 * from Node's, which would make the page's two renders disagree.
 */
async function countryOptions(): Promise<{ code: string; name: string }[]> {
  const result = await api.GET("/v1/countries").catch(() => undefined);
  const names = new Intl.DisplayNames("en", { type: "region" });
  return (result?.data?.codes ?? [])
    .map((code) => ({ code, name: names.of(code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}
