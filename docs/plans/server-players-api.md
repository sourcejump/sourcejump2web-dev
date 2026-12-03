# Server player lists

The Home and Servers cards turn the `x/y players` count into a button that opens a dialog listing who's on
that server (`web/src/features/home/ServerPlayers.tsx`). The API doesn't expose this yet. Until it does, the
dialog shows "Player lists aren't available for servers yet" (on a 404 or 405) and nothing else breaks.

During local development, `/servers?preview=mock` shows sample server, activity, and roster states without the server API.

## What the site asks for

```
GET /v1/servers/{ip}/{port}/players
```

The browser calls this on the site's own origin, which passes `/v1/*` to the API like every other call. It
isn't cached (`cache: "no-store"`), because the list changes by the minute.

### Response `200`

```json
{
  "players": [
    {
      "steamid64": "76561198000000000",
      "name": "desp",
      "avatar_url": "https://avatars.steamstatic.com/...jpg",
      "country_code": "IR",
      "connected_seconds": 1840
    }
  ]
}
```

| Field               | Type             | Notes                                                       |
| ------------------- | ---------------- | ----------------------------------------------------------- |
| `steamid64`         | string           | Required. Links to `/players/{steamid64}`.                  |
| `name`              | string           | Required. The current in-game name.                         |
| `avatar_url`        | string \| null   | Optional. Same source as `PlayerRef.avatar_url`.            |
| `country_code`      | string \| null   | Optional. ISO 3166-1 alpha-2, same as `PlayerRef`.          |
| `connected_seconds` | integer \| null  | Optional. How long they've been on. Shown as `12m` / `1h 4m`. |

Order the list however the server reports it. Joining order or longest-connected first both read fine. Bots
and SourceTV should be left out.

### Other statuses

- `404`: no such server. The site also treats a 404 from a missing route as "not available yet".
- Any other non-2xx: the dialog says "Couldn't load the players."

## Where the data comes from

The servers already send a heartbeat (`POST /v1/servers/heartbeat`) that the listing's `players` count comes
from. The simplest route:

1. **Plugin.** Add each connected human's SteamID64 and connect time to the heartbeat payload (skip
   `IsFakeClient` and SourceTV).
2. **API.** Keep the latest list per server alongside the existing heartbeat state. It's ephemeral, so memory
   (or the same store the count lives in) is enough, with no new table. Drop it when the server goes stale, the
   same way `online` flips.
3. **API.** Add the `GET` route above. Join the SteamIDs against known players for `name`, `avatar_url` and
   `country_code`. A player the site has never seen still gets returned with their in-game name and no
   avatar.
4. **OpenAPI.** Add the route and a `ServerPlayer` schema, then run `just openapi`. Once it's in
   `web/src/api/schema.ts`, swap the hand-written `fetch` and `ServerPlayer` interface in `ServerPlayers.tsx`
   for `api.GET(...)` and `Schemas["ServerPlayer"]`.

## Privacy

This only says who's on a public server right now, which anyone in the server browser can already see, so
no new setting is needed. If players ever get a "hide my profile" option, the API should return those
players without `steamid64` or `avatar_url`. The dialog would then need a non-link fallback for them.
