# Site API
The website's endpoints; staff tools: `staff-api.md`. Rules for all clients and game servers' endpoints: `api.md`.

## Sign-in and sessions
Steam sign-in (OpenID 2.0), answering browsers (redirects, cookies) via the site's origin.
- Steam must confirm its answer (`check_authentication`). Only signed fields count, the return URL must be our callback, a nonce works once, under 5 minutes old (`openid_nonces`). The callback URL must carry the value `/v1/auth/steam` put in the `sj_sign_in` cookie, tying sign-in to its browser. Refused: `/sign-in/failed`; cancelled: back where they were. `return_to` must be a path on our site, else `/`.
- A session is 32 random bytes in the `sj_session` cookie (`HttpOnly; Secure; SameSite=Lax`). Only the SHA-256 is stored. It lasts 30 days from last use (expiry moves at most daily).
- Sign-out and `…/sign-out-everywhere` (all sessions) need our `Origin` header. A missing session answers `401` without `WWW-Authenticate`.
- `SJ_PUBLIC_URL` (where players reach the site) sets redirects and the origin check.

## Players and privileges
- `GET /v1/players` (`players/list.rs`): a search, else who ran in 30 days; latest run, runs/day, `total`.
- Profiles take any SteamID form, answering with the SteamID64. Placements rank PBs per board; equal times share one.
- Per style, a profile counts completed maps (main tracks, of the map list's; per tier of `maps_by_tier`), bonuses and world records, with the first 50 main-track personal bests by map; `…/personal-bests?style=&tracks=main|bonuses&q=&cursor=` pages on (`q`: map name), `records=true` keeps world records (2.0 only). Plus `world_record_time`, `has_replay`. No `style`: every style, newest first; `all_styles` counts across styles. `…/runs?map=&style=&track=`: a board's valid runs, fastest first; `…/runs/by-day?day=`: a UTC day's, newest first. `activity`: a year's runs per day (`players/activity.rs`). Ranks: `main_standing`, `bonus_standing` (lead 2026-11-04).
- `PUT /v1/players/{player}/details` (`players/details.rs`): setup and a country (`GET /v1/countries`), a save per 5 s; others' need `manage_bans` and a logged reason. Old-site setup first.
- Avatar, country (unless picked) and name (until a run gives one) come from Steam's profile XML, at sign-in, after a run if never fetched, on viewing one a day old (1 h after failing): 1 request per 2 s, 50 queued. ISO country codes: `players/countries.rs`.
- Privileges are a bitmap in `players.privileges` (`players/privileges.rs`). Bits never move; the API sends names. `players.restrictions` is unused (bans hold them). The CLI (`privileges grant|revoke|list`) and staff tools share `staff/privileges.rs`.
- `…/background` (`players/background.rs`): `PUT` sets your own (`image_id` of any map picture, `x`, `y` 0–100, `zoom` 1–3; one save per 5 s); `DELETE`: yours, or with `manage_bans` and a logged reason anyone's. Gone with its picture. Picker: `GET /v1/backgrounds/maps?q=`, 8 maps.

## Badges
- `GET /v1/badges` (`badges/`): unretired, by category; signed in, `viewer` on each (earned, or done of total); `players` (2.0). `…/collectors`: by run-earned; `…/activity`: latest.
- `…/badges/{id}?holder=`: progress and run per map, recent holders, `holder`'s earning.
- `GET /v1/players/{player}/badges`: owner's order, set by `PUT /v1/me/badges/order` (`badge_ids`, same origin; held only; rest by date).
- `GET /v1/maps/{map}/badges`: badges naming it or its sets; `/activity`.

## Maps and leaderboards
- The map list holds every map with a run (`maps.last_run_at`, on ingest); ranking open. Sorts: name, players, last/first run (`listed_at`), tier, main-track record; `tier` keeps one tier (`stats`' lists too). `player` (any SteamID) with `completed=true|false` keeps maps whose main track they have or haven't finished; `completed` counts them. `times=true` adds each map's top 3 and `viewer`'s place. `stats`: tiers, 5 newest, week's 5 most played.
- Of equal times on a board, the earlier leads and holds the WR.
- `GET /v1/maps/{map}` carries every style and track's top 25, `next_cursor` and WR history; `…/leaderboard?cursor=` pages on (opaque cursors).
- WR history: every run faster than all finished before it on its board (`finished_at`); ties don't count.
- Tiers: the `tiers` policy holds the tier count (CLI `tiers count`; never below a tier a map holds), `map_tiers` the tier per map and track (append-only, newest in force). No tier is served until a count is published.
- A run opens by ID with stats, server and place (while a PB); compliance, keys private.
- Pre-2.0 runs (`legacy_*` tables, `legacy.rs`) count toward no 2.0 standing: not WRs, WR histories, placements or `…/records`. The normal style's main track has two more views on `…/leaderboard` and `…/personal-bests`: `view=all` (each player's faster of 2.0 and legacy), `view=legacy`; entries carry `legacy`; a legacy `run_id` is the old site's, at `GET /v1/legacy-runs/{id}` (no run page). `legacy_record_history` charts Pre-2.0. Banned players' legacy runs are left out; legacy-only ones get pages.
- Staff rate tracks and set images on the map's Manage view or the CLI (`maps tier`, `maps image`), logged, and set `description` (≤1000 chars), `released` (year, month or day) and `mapper` (made if new).
- A map holds up to 10 pictures (`map_images`, in order; the first is the cover). PNG, JPEG or WebP (≤ 15 MB, at least 1920×1080) is cropped to 16:9, centred, stored as 1920×1080 and 480×270 WebP at quality 80 (`maps/image.rs`), named by content hash, cached for good, deleted with the picture. `GET /v1/maps/{map}` carries `images` (both URLs; `focus` 0–100, the strip a banner shows); lists carry the cover as `image`. Browsers read them from `SJ_S3_PUBLIC_URL` (ADR 0006).
- Link cards (`maps/card.rs`): one 1200×630 JPEG per map with a cover (`card_url`; runs' `map_card_url`); other pages: `web/public/link-card.jpg` (`site-card`).

## Player leaderboards
- `GET /v1/leaderboards?style=&track=main|bonuses` gives a style and kind of track's top 20 (`limit`) by points and by tracks completed (`leaderboards.rs`); equal shown (rounded) values share a rank. `view=legacy` ranks legacy records (one style, main tracks, old tiers), banned players out. `GET /v1/leaderboards/points|completed` is one list in full (`limit`, `offset`, `total`), and each player's world records in that style and kind of track (`leaderboards/list.rs`).
- Points per PB (`PointsPolicy` in `policies.rs`, SQL `points_for`): a finishing value by tier, plus a share of the board's record value, all of it at the WR and less further behind, relative to the median. Untiered tracks earn 0. Until a `points` policy is published the API uses `PointsPolicy::DRAFT` (third draft, provisional: lead, 2026-11-26) and says `draft`.
- Stored, not computed per visit (lead, 2026-10-26): `personal_bests.points`, `standings` (per style, main and bonuses apart) and `legacy_standings`, recounted by `leaderboards/standings.rs` where they change: a track when a personal best or its tier changes there (a new WR, finisher or median moves all); everything on a points or tiers policy, or at startup if the formula changed; legacy on bans, lifts, imports. An advisory lock serializes them. So are world records (`leaderboards/world_records.rs`): holders, `runs.was_record`, per board.

## Activity
- `GET /v1/runs?style=&track=main|bonus&min_tier=&records=&cursor=` (`runs/recent.rs`): valid runs, newest first (`total` on page 1), with tier, `main_track_tier` (for bonus rows), `placement` among earlier valid runs (null unless a new PB), `world_record` (as in WR history), `gap` to the record faced, `has_replay`. `min_tier` matches nothing until tiers are published.

## Daily totals
- `GET /v1/daily-totals/players|runs?range=month|year|all` (`daily_totals.rs`, hourly): players with a time (incl. pre-2.0), 2.0 runs and WRs per UTC day.

## Server list
- `GET /v1/servers` shows only addresses in `server_listings`, kept by staff (lead, 2026-10-20), heard from within the `servers` policy's `listed_hours` (24); `online` means within `online_minutes` (25). Without the policy the list is empty. *Connected*: the latest heartbeat had a still-valid key. Compliance and versions aren't public. `whitelist` (staff-set: only approved players join) puts it under the Whitelist tab.
- [`GET /v1/servers/activity`](server-activity.md) returns completed buckets of server counts, average players, and peak players.
- Staff with `manage_servers` see every server on `/servers`: unlisted ones dimmed, toggles to list or unlist and to mark whitelist, and a dialog with its last report (versions, plugins, compliance, reported IP, key), loaded in the browser, never in the server render. The CLI's `servers seen|list|unlist` do the same.

## Community posts
- Articles (Markdown) and YouTube videos (a link and optional note; linked out, never embedded, lead 2026-10-20). `post_community` posts and edits or removes its own; `manage_posts` edits anyone's, with a logged `reason` (`edit_post`, fields changed) for someone else's. Writes need a session and our `Origin`.
- `body_html` is rendered on each read by `posts/markdown.rs`, the only place deciding what HTML a post may contain: raw HTML becomes text, images their alt text, and links keep only web, mail and on-site addresses, opening `nofollow noopener`.
- A video link in any common form is stored as its YouTube ID (`posts/youtube.rs`), served back as a watch link.
- Pages link to `/community/{id}-{slug}`; only the ID counts. Removing a post hides it and keeps the row. `DELETE /v1/posts/{post}` is for the author only.

## Run comments
- `/v1/runs/{id}/comments` (`runs/comments.rs`): players not banned from posting comment and reply 1 level deep (plain text, one per 30 s); the runner pins one; authors `DELETE` theirs (lead 2026-10-29). 25 threads a page, 3 replies each; more at `…/replies`.

## Replay viewer
- Viewer files and CS:S stock content: `docs/replay-viewer.md`.
