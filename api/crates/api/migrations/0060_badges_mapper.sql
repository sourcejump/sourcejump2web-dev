-- "Made a map" badges (`badges::Rule::Mapped`): naming a map's mapper can earn one, so those badges are checked
-- again for everyone. A trigger rather than a call in the staff code, as with sets and tiers (0059). Only the
-- top level is looked at: the rule can't be part of another.
CREATE FUNCTION maps_mapper_named() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    UPDATE badges SET stale_at = now() WHERE rule->>'kind' = 'mapped' AND retired_at IS NULL;
    RETURN NULL;
END;
$$;

CREATE TRIGGER maps_mapper_named
    AFTER UPDATE OF mapper_steamid64 ON maps
    FOR EACH STATEMENT EXECUTE FUNCTION maps_mapper_named();
