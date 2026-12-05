# Profile backgrounds and badges

Apply API migration `0060_player_showcase.sql` before deploying this API version. The website reads backgrounds and badges from `GET /v1/players/{player}/showcase`. Older APIs can serve the rest of the profile while this endpoint is unavailable.

- `PUT /v1/players/{player}/background` accepts a saved map screenshot ID or `null` to restore the default. Only the signed-in owner can save, subject to profile-edit restrictions. The screenshot can belong to any map. Deleting it restores the default automatically.
- Staff with `manage_privileges` can award a badge using `POST /v1/staff/players/{player}/badges` and remove it using `DELETE /v1/staff/players/{player}/badges/{id}`. The form accepts a custom title and one of four icons. Both changes require a reason and appear in the staff log.
- Verified-server heartbeats report aggregate player counts, and runs record completed times. Neither measures individual connected time. Tracking verified-server playtime would require the plugin to report authenticated per-player session intervals before the API can display totals. Historical totals cannot be recovered from these records.
