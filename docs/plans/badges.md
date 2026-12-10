# Badges
Achievements earned by a rule or awarded by staff: name, description, category, picture.

## Decided
- Called badges. The `Badge` UI primitive gets renamed.
- Typed rules staff fill in on the site, plus manual awards: staff data, not migrations; `manage_badges`, every change logged (lead, 2026-12-07).
- Checked by our own worker after ingest, never while a server waits (lead, 2026-12-07).
- A badge earned by a run goes when staff invalidate that run and the rule no longer holds. Manual badges stay until removed. "Held a WR" stays (lead, 2026-12-07).
- Editing a rule, set or tier never takes a badge away, only affects new awards (lead, 2026-12-07).
- Pre-2.0 runs never count. Legacy-based badges are awarded by hand, from lists staff review (lead, 2026-12-07).
- Artwork in the site's style: flat face, one outline in the material's colour, emblem toned to it (lead, 2026-12-07).
- Frames (lead, 2026-12-07): circle maps, hexagon records, shield skill, diamond staff; bronze to platinum, emerald, ruby, sapphire; rare: obsidian, crystal, holographic.
- Staff tools (lead, 2026-12-07): editor in a dialog on `/badges/manage`. Retire, don't delete (only with no holders); un-retiring awards what was missed. A removed badge stays gone until staff award it. `/id/` links flagged (no Steam Web API key). Manual rule: "Awarded by staff". Notes needed to award and remove.

## Rules
A rule (`badges/rule.rs`) is a typed enum stored as tagged JSON, the truth. Kinds: `finish`, `record`, `all`, `any`, `mapped` (named a map's mapper; kept if that changes, lead 2026-12-09), `manual`. Finish and record rules have four parts:
- **Maps**: one map, a list (map set, edited in the badge editor; lead, 2026-12-09), a tier range, or any map.
- **Style**: any (mixed), one named style, `same` (the whole goal on one style), or every ranked style.
- **Track**: main, bonus N, any bonus, or any.
- **Goal** (finish): one, all, at least N maps (each optionally under a time), or all on one style under a total. **Record**: N boards, ever set (`runs.was_record`) or held at once now.

New badges are new combinations first; a new kind only when none fits. `Rule::check` refuses nonsense.

Each rule makes its requirements text and map list (`requirements.rs`): text and check agree. `badges try <rule.json> [steamid]` tries a rule, awarding nothing.

## Checking runs
`badges/worker.rs`, in the API process, off the record events (`record_events.rs`), woken on commit. **Index** (`index.rs`): rule parts filed under map, set, tier or any, rebuilt when a rule changes or a badge is retired (`badge_worker.rules_version`). **Match** a run in memory; **confirm**: drop held badges and banned players, award what the run settles, query the rest per player. **Award** through `insert_awards`, which skips retired badges and staff removals, `ON CONFLICT DO NOTHING`.

An invalidation re-checks every run-earned badge of that player. A badge goes if unmet, or moves to a valid run. `stale_at` marks badges to backfill (new, rule edited, set or tier change, by trigger). A daily check awards anything missed (ended bans, records passed on) and re-checks badges held through invalid runs; `badges check-all` runs it now.

Rules compile to SQL for one player or everyone (`query.rs`), up to 50 per query.

## Storage
Migration 0059: `badges` (rule, art, holders by trigger, `stale_at`, `retired_at`), `badge_categories`, `map_sets`, `map_set_maps`, `player_badges` (run or staff, owner's order), `player_badge_removals`, `badge_collectors` (trigger), `badge_worker`.

## Pages
- Profile row in the owner's order (drag or arrow keys). Dialog (`?badge=`); from a profile (`&holder=`), their earning run, then the viewer's progress (coordinator, 2026-12-08).
- `/badges` (coordinator, 2026-12-08; lead, 2026-12-09): Badges (category, sort, unearned faded), Collectors (run-earned only), Activity.
- Map page: up to 4 above the boards; a Badges view has all and who earned them (lead, 2026-12-09).
- Rarity: of players with a 2.0 run (`badge_worker.players`; `daily_totals` has pre-2.0 too).
- Progress (`progress.rs`) judges the award query's `ranked` rows as `push_met` (tests compare). One part per query, four at once: unions of 50 took 1.4 s. Bench: `/badges` 38 ms, dialog 8, map 21, profile 4.
- Staff: `/badges/manage`, Manage views; `staff-api.md`.

## Artwork
Drawn by the API in Rust (`badges/art/draw.rs`) on save: no second toolchain. 256 px WebP, ~8 KB. Frames and materials are code; `image_made_from` fingerprints them, and startup redraws changed ones. Old ones keep placeholders.
- Emblems (`badge_emblems`, files in storage): cut-outs toned per material, map picture crops. Generated ones: the steps are atop `scripts/badge-emblems.py`.

## Slices
| # | Slice | Status |
|---|---|---|
| 0 | Mockups at `/dev/badges` | done |
| 1 | Schema, rule types, requirements text, compiled queries | done (local) |
| 2 | Worker: index, record feed, invalidation, backfill, nightly check; load test with 50,000 badges | done (local) |
| 3 | Staff: badges, sets, manual and bulk awards | done (local) |
| 4 | Profile row and ordering, dialog, badges page, map page | done (local) |
| 5 | Drawn pictures, frame set, emblem library, picker | done (local) |

## Settled while building (lead left these to the agent, 2026-12-07)
- Awards found later (new badge, nightly check) are dated by the qualifying personal best; live ones are exact.
- Tier rules match nothing until tiers are published.
- Re-checks use the rule as it is now ("held at once" too). Banned players keep their badges.
- Load test (2M personal bests, 20,000 players, 50,000 badges, 25M earned): index 0.6 s; a run 21 ms; daily check with nothing new 4 min; ~150 bytes per earned badge. Badges differing only in a count share one pass.
- Staff (slice 3): privilege bit 11. A hand award is one log entry, shown in each player's log. Set edits send maps added and removed.

## Open questions
- Hidden badges (requirements not shown until earned)?
