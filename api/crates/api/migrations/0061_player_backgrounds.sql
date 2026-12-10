-- A player's profile background: one of a map's pictures, placed by the player. It refers to the picture rather
-- than copying it, so a picture staff remove from a map leaves every profile that used it too, and nothing more
-- is stored. Checked by the API (`players/background.rs`); the checks here only keep the table sane.
CREATE TABLE player_backgrounds (
    player_steamid64 bigint PRIMARY KEY REFERENCES players (steamid64),
    image_id bigint NOT NULL REFERENCES map_images (id) ON DELETE CASCADE,
    -- The point of the picture that stays put while zooming, in percent of its width and height; see
    -- `web/src/ui/Backdrop.tsx` for how a header draws it.
    x real NOT NULL CHECK (x BETWEEN 0 AND 100),
    y real NOT NULL CHECK (y BETWEEN 0 AND 100),
    zoom real NOT NULL CHECK (zoom BETWEEN 1 AND 3),
    -- When the player last saved, for the pause between saves.
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Removing a map picture finds the backgrounds that use it.
CREATE INDEX player_backgrounds_image ON player_backgrounds (image_id);
