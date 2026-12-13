-- A ten-minute public demonstration. These rows have no link to a cabinet,
-- a person or a Better Auth account. The payload is a pair of finite states.
CREATE UNLOGGED TABLE demo_family_scenes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  desk_hash bytea NOT NULL UNIQUE,
  invite_hash bytea UNIQUE,
  family_hash bytea UNIQUE,
  revision integer NOT NULL DEFAULT 0,
  child smallint NOT NULL CHECK (child IN (0, 1)),
  jade text NOT NULL CHECK (jade IN ('asked','confirmed','today','waiting','called')),
  zoe text NOT NULL CHECK (zoe IN ('offered','confirmed','today','waiting','called')),
  slot smallint NOT NULL CHECK (slot IN (0, 1)),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '10 minutes'),
  CHECK ((invite_hash IS NULL) <> (family_hash IS NULL))
);
CREATE INDEX demo_family_expiry ON demo_family_scenes (expires_at);

CREATE FUNCTION notify_demo_family_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('super_orto_demo_family', OLD.id::text);
  RETURN NULL;
END;
$$;
CREATE TRIGGER demo_family_change AFTER UPDATE OR DELETE ON demo_family_scenes
  FOR EACH ROW EXECUTE FUNCTION notify_demo_family_change();
