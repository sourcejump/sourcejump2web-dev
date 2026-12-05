ALTER TABLE players
    ADD COLUMN background_image_id bigint REFERENCES map_images (id) ON DELETE SET NULL;

CREATE INDEX players_background_image ON players (background_image_id)
    WHERE background_image_id IS NOT NULL;

CREATE TABLE player_badges (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    player_steamid64 bigint NOT NULL REFERENCES players (steamid64) ON DELETE CASCADE,
    title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 48),
    icon text NOT NULL CHECK (icon IN ('badge', 'star', 'medal', 'trophy')),
    UNIQUE (player_steamid64, title, icon)
);
