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
      className="border-border bg-bg/90 flex w-full min-w-0 flex-col gap-2 rounded-lg border px-3.5 py-3 lg:max-w-lg lg:flex-1"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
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
      {shown.length > 0 ? (
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3">
          {shown.map(({ key, label }) => (
            <div key={key} className="min-w-0">
              <dt className="text-text-muted text-xs">{label}</dt>
              <dd className="text-text text-sm font-medium wrap-anywhere tabular-nums">
                {String(details?.[key])}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-text-muted text-sm">
          {own
            ? "Add your setup, so others can see what you play with."
            : "No details yet."}
        </p>
      )}
      {player.details_from_old_site && (
        <p className="text-text-subtle text-xs">
          From the old site{own ? ", until you save your own" : ""}.
        </p>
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
