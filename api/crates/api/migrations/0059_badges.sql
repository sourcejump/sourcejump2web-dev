-- Badges: achievements players earn by meeting a badge's rule, or that staff award by hand (`badges.rs`).
-- Badge definitions are staff data, edited on the site, never migrations. The badge worker (`badges/worker.rs`)
-- awards them from the record events, backfills new and changed badges, and checks everything nightly.

-- Groups on the badges page, in `position` order.
CREATE TABLE badge_categories (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL UNIQUE CHECK (length(name) BETWEEN 1 AND 40),
    position smallint NOT NULL DEFAULT 0
);

-- Named lists of maps staff keep ("Old school"). Badges refer to a set by ID, and map pages list a map's sets.
CREATE TABLE map_sets (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL UNIQUE CHECK (length(name) BETWEEN 1 AND 60),
    description text CHECK (length(description) BETWEEN 1 AND 300),
    created_at timestamptz NOT NULL DEFAULT now(),
    -- NULL when made from the command line, as in the staff log.
    created_by bigint REFERENCES players (steamid64),
    edited_at timestamptz,
    edited_by bigint REFERENCES players (steamid64)
);

CREATE TABLE map_set_maps (
    set_id bigint NOT NULL REFERENCES map_sets (id) ON DELETE CASCADE,
    map_id bigint NOT NULL REFERENCES maps (id),
    PRIMARY KEY (set_id, map_id)
);

-- A map's sets, for its page and for finding the badges a run on it could earn.
CREATE INDEX map_set_maps_map ON map_set_maps (map_id);

-- The emblems badge pictures are drawn with: cut-out pictures (generated, or uploaded by staff) and square
-- crops of map pictures (`badges/art/emblem.rs`). Kept for good, so a badge's picture can always be drawn again.
CREATE TABLE badge_emblems (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
    -- `cutout`: toned onto the frame's material. `photo`: a map picture crop, drawn as it is.
    kind text NOT NULL CHECK (kind IN ('cutout', 'photo')),
    -- Its file in storage, named by its content, so the same picture is never added twice.
    key text NOT NULL UNIQUE,
    -- The map a photo was cropped from.
    map_id bigint REFERENCES maps (id),
    added_at timestamptz NOT NULL DEFAULT now(),
    -- NULL when added from the command line, as in the staff log.
    added_by bigint REFERENCES players (steamid64)
);

CREATE TABLE badges (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL UNIQUE CHECK (length(name) BETWEEN 1 AND 40),
    description text NOT NULL CHECK (length(description) BETWEEN 1 AND 200),
    category_id bigint NOT NULL REFERENCES badge_categories (id),
    -- Order within the category.
    position smallint NOT NULL DEFAULT 0,
    -- What earns it: the API's `badges::Rule` as tagged JSON, checked when saved. The source of truth for
    -- awards and for the requirements text. Editing it never takes the badge from anyone (lead, 2026-12-07).
    rule jsonb NOT NULL CHECK (jsonb_typeof(rule) = 'object'),
    -- How its picture is drawn: the API's `badges::art::ArtChoice` as JSON, a frame, material, background and
    -- `badge_emblems` ID, or a placeholder icon for badges saved before pictures were drawn. Frames and
    -- materials are defined in code, so adding one needs no migration.
    art jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(art) = 'object'),
    -- The drawn picture in storage (`badges/art/<hash>.webp`); NULL while it shows a placeholder.
    image_key text,
    -- A fingerprint of what the picture was drawn from (the frame's and material's definitions, the drawing
    -- code's version and the emblem's file). The API draws again, at startup, every picture whose inputs changed.
    image_made_from text,
    -- How many players have it. Kept by the `player_badges_*` triggers below, so lists never count rows.
    holders integer NOT NULL DEFAULT 0 CHECK (holders >= 0),
    -- Set when everyone must be checked against the rule: a new badge, a changed rule, or a change to the
    -- maps it covers (a set edit, a re-tier). The worker checks it and clears it if it hasn't moved since, so a
    -- change made during a check is checked again. Awards only: no change takes a badge away (lead, 2026-12-07).
    stale_at timestamptz DEFAULT now(),
    -- Retired badges leave the badges page and are no longer awarded; holders keep them (lead, 2026-12-07).
    retired_at timestamptz,
    retired_by bigint REFERENCES players (steamid64),
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by bigint REFERENCES players (steamid64),
    edited_at timestamptz,
    edited_by bigint REFERENCES players (steamid64)
);

-- Who has which badge. About 100 bytes a row with its indexes.
CREATE TABLE player_badges (
    player_steamid64 bigint NOT NULL REFERENCES players (steamid64),
    badge_id bigint NOT NULL REFERENCES badges (id),
    -- When the rule was met (the earning run's finish time), or when staff awarded it.
    earned_at timestamptz NOT NULL,
    -- The run that earned it. If staff invalidate this run, the badge stays only if the rule still holds
    -- without it. NULL for a badge awarded by hand, which stays until staff remove it.
    run_id bigint REFERENCES runs (id),
    awarded_by bigint REFERENCES players (steamid64),
    note text CHECK (length(note) BETWEEN 1 AND 300),
    -- The owner's order on their profile; NULL sorts by date after the ordered ones.
    position smallint,
    PRIMARY KEY (player_steamid64, badge_id),
    CONSTRAINT player_badges_one_source CHECK (run_id IS NULL OR awarded_by IS NULL)
);

-- The badges a run earned, for when it is invalidated.
CREATE INDEX player_badges_run ON player_badges (run_id) WHERE run_id IS NOT NULL;
-- A badge's holders, newest first.
CREATE INDEX player_badges_badge ON player_badges (badge_id, earned_at);
-- One player's records, for record rules checked for one player (progress on the badge pages, a run's
-- check). Without it the planner reads every record on the site through the board index and filters.
CREATE INDEX runs_player_records ON runs (player_steamid64) WHERE was_record AND invalidated_at IS NULL;

-- Badges staff removed from a player. A removed badge stays gone: no run, backfill or nightly check awards it
-- again; staff awarding it by hand deletes the row (lead, 2026-12-07).
CREATE TABLE player_badge_removals (
    player_steamid64 bigint NOT NULL REFERENCES players (steamid64),
    badge_id bigint NOT NULL REFERENCES badges (id) ON DELETE CASCADE,
    removed_at timestamptz NOT NULL DEFAULT now(),
    removed_by bigint REFERENCES players (steamid64),
    PRIMARY KEY (player_steamid64, badge_id)
);

-- Badges each player earned by runs, for the Collectors board: staff awards (one-off, legacy) don't count, so
-- nobody climbs it by hand (lead, 2026-12-09). Kept by the triggers below; reading it never counts badges.
CREATE TABLE badge_collectors (
    player_steamid64 bigint PRIMARY KEY REFERENCES players (steamid64),
    earned integer NOT NULL CHECK (earned >= 0)
);
CREATE INDEX badge_collectors_rank ON badge_collectors (earned DESC, player_steamid64);
-- Badges earned site-wide, newest first, for the badges page's Activity.
CREATE INDEX player_badges_earned ON player_badges (earned_at);

-- Holder and collector counts move once per statement, not per row: the worker awards thousands of badges in one insert,
-- and a row trigger would update the same badge rows over and over.
CREATE FUNCTION player_badges_added() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    UPDATE badges b SET holders = holders + c.n
    FROM (SELECT badge_id, count(*) AS n FROM changed GROUP BY badge_id) c WHERE b.id = c.badge_id;
    INSERT INTO badge_collectors AS bc (player_steamid64, earned)
    SELECT player_steamid64, count(*) FROM changed WHERE awarded_by IS NULL GROUP BY player_steamid64
    ON CONFLICT (player_steamid64) DO UPDATE SET earned = bc.earned + EXCLUDED.earned;
    RETURN NULL;
END;
$$;

CREATE FUNCTION player_badges_removed() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    UPDATE badges b SET holders = holders - c.n
    FROM (SELECT badge_id, count(*) AS n FROM changed GROUP BY badge_id) c WHERE b.id = c.badge_id;
    UPDATE badge_collectors bc SET earned = earned - c.n
    FROM (SELECT player_steamid64, count(*) AS n FROM changed WHERE awarded_by IS NULL GROUP BY 1) c
    WHERE bc.player_steamid64 = c.player_steamid64;
    RETURN NULL;
END;
$$;

CREATE TRIGGER player_badges_added
    AFTER INSERT ON player_badges
    REFERENCING NEW TABLE AS changed
    FOR EACH STATEMENT EXECUTE FUNCTION player_badges_added();

CREATE TRIGGER player_badges_removed
    AFTER DELETE ON player_badges
    REFERENCING OLD TABLE AS changed
    FOR EACH STATEMENT EXECUTE FUNCTION player_badges_removed();

-- The counts above follow rows by badge, so a row never moves to another badge.
CREATE FUNCTION player_badges_keep_badge() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'a player badge cannot move to another badge';
END;
$$;

CREATE TRIGGER player_badges_keep_badge
    BEFORE UPDATE OF badge_id ON player_badges
    FOR EACH ROW WHEN (NEW.badge_id <> OLD.badge_id) EXECUTE FUNCTION player_badges_keep_badge();

-- A badge moving between a run and a staff award (an award that becomes run-earned) moves a collector count.
CREATE FUNCTION player_badges_source_changed() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    UPDATE badge_collectors bc SET earned = earned + c.n
    FROM (SELECT n.player_steamid64,
                 sum((n.awarded_by IS NULL)::int - (o.awarded_by IS NULL)::int) AS n
          FROM new_rows n JOIN old_rows o USING (player_steamid64, badge_id)
          WHERE (n.awarded_by IS NULL) <> (o.awarded_by IS NULL)
          GROUP BY n.player_steamid64) c
    WHERE bc.player_steamid64 = c.player_steamid64;
    INSERT INTO badge_collectors (player_steamid64, earned)
    SELECT n.player_steamid64, count(*) FROM new_rows n JOIN old_rows o USING (player_steamid64, badge_id)
    WHERE n.awarded_by IS NULL AND o.awarded_by IS NOT NULL
    GROUP BY n.player_steamid64
    ON CONFLICT (player_steamid64) DO NOTHING;
    RETURN NULL;
END;
$$;

CREATE TRIGGER player_badges_source_changed
    AFTER UPDATE ON player_badges
    REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows
    FOR EACH STATEMENT EXECUTE FUNCTION player_badges_source_changed();

CREATE INDEX badges_stale ON badges (stale_at) WHERE stale_at IS NOT NULL;

-- The badge worker's state: where it is in the record events, which badge rules its in-memory index was built
-- from, and when it last checked every badge. One row.
CREATE TABLE badge_worker (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    -- The record-events cursor (`record_events.rs`) the worker has handled everything before.
    tx bigint NOT NULL,
    id bigint NOT NULL,
    -- Bumped whenever a badge is added, removed, retired or has its rule changed, so the worker rebuilds its
    -- index.
    rules_version bigint NOT NULL DEFAULT 0,
    checked_all_at timestamptz,
    -- Players with a 2.0 personal best, counted by that check: how rare a badge is. `daily_totals.players`
    -- counts pre-2.0 players too, and counting live reads every personal best.
    players integer NOT NULL DEFAULT 0
);

-- Events from before badges existed have nothing to award; new badges are backfilled instead.
INSERT INTO badge_worker (tx, id) VALUES (pg_snapshot_xmin(pg_current_snapshot())::text::bigint, 0);

CREATE FUNCTION badges_rules_changed() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    UPDATE badge_worker SET rules_version = rules_version + 1;
    RETURN NULL;
END;
$$;

CREATE TRIGGER badges_rules_changed
    AFTER INSERT OR UPDATE OF rule, retired_at OR DELETE ON badges
    FOR EACH STATEMENT EXECUTE FUNCTION badges_rules_changed();

CREATE FUNCTION badges_rule_edited() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.rule IS DISTINCT FROM OLD.rule THEN
        NEW.stale_at := now();
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER badges_rule_edited
    BEFORE UPDATE OF rule ON badges
    FOR EACH ROW EXECUTE FUNCTION badges_rule_edited();

-- A map added to a set can complete it for players who have that map; badges over the set are checked again.
-- Triggers rather than calls in the staff code, so no path that edits sets or tiers can forget.
CREATE FUNCTION map_set_maps_added() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    UPDATE badges b SET stale_at = now()
    WHERE EXISTS (
        SELECT 1 FROM (SELECT DISTINCT set_id FROM added) a
        WHERE jsonb_path_exists(b.rule, '$.** ? (@.kind == "set" && @.set_id == $set)',
                                jsonb_build_object('set', a.set_id))
    );
    RETURN NULL;
END;
$$;

CREATE TRIGGER map_set_maps_added
    AFTER INSERT ON map_set_maps
    REFERENCING NEW TABLE AS added
    FOR EACH STATEMENT EXECUTE FUNCTION map_set_maps_added();

-- A removed map can complete a set too ("all maps in"), so removals count as well.
CREATE TRIGGER map_set_maps_removed
    AFTER DELETE ON map_set_maps
    REFERENCING OLD TABLE AS added
    FOR EACH STATEMENT EXECUTE FUNCTION map_set_maps_added();

-- A re-tier can bring a map into a badge's tier range. Only badges whose range holds the new tier can gain.
CREATE FUNCTION map_tiers_assigned() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    UPDATE badges b SET stale_at = now()
    WHERE EXISTS (
        SELECT 1 FROM (SELECT DISTINCT tier FROM assigned) a
        WHERE jsonb_path_exists(b.rule, '$.** ? (@.kind == "tiers" && @.min <= $tier && @.max >= $tier)',
                                jsonb_build_object('tier', a.tier))
    );
    RETURN NULL;
END;
$$;

CREATE TRIGGER map_tiers_assigned
    AFTER INSERT ON map_tiers
    REFERENCING NEW TABLE AS assigned
    FOR EACH STATEMENT EXECUTE FUNCTION map_tiers_assigned();
