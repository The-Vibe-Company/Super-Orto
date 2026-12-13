-- Each request belongs to exactly one appointment and at most one explicit
-- family link. A local palette is never visible from a family link.
CREATE TABLE colour_wishes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  visit_id uuid NOT NULL,
  link_id uuid,
  day date NOT NULL,
  minute smallint NOT NULL,
  style text CHECK (style ~ '^[mc][0-9a-f]{12}$' AND length(style)=13),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  author_id text REFERENCES "user"(id) ON DELETE SET NULL,
  chosen_at timestamptz,
  reviewed_at timestamptz,
  reviewer_id text REFERENCES "user"(id) ON DELETE SET NULL,
  ended_at timestamptz,
  reason text CHECK (reason IN ('removed','changed','cancelled','missed','done','revoked','seated','expired','archived')),
  version integer NOT NULL DEFAULT 1,
  CHECK ((style IS NULL)=(chosen_at IS NULL)),
  CHECK (style IS NOT NULL OR reviewed_at IS NULL),
  CHECK (link_id IS NOT NULL OR reviewed_at IS NOT NULL),
  CHECK ((ended_at IS NULL)=(reason IS NULL)),
  FOREIGN KEY(clinic_id,visit_id) REFERENCES visits(clinic_id,id) ON DELETE CASCADE,
  FOREIGN KEY(clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE,
  FOREIGN KEY(clinic_id,link_id,patient_id) REFERENCES family_members(clinic_id,link_id,patient_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX one_live_colour ON colour_wishes(clinic_id,visit_id) WHERE ended_at IS NULL;
CREATE INDEX patient_colours ON colour_wishes(clinic_id,patient_id,created_at DESC);
CREATE INDEX recent_colours ON colour_wishes(clinic_id,created_at DESC);

-- This also covers changes by the household planner, family requests and
-- other ways to move a visit. Restoring a slot cannot revive an earlier link.
CREATE FUNCTION finish_visit_colours() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE why text;
BEGIN
  IF (NEW.patient_id,NEW.day,NEW.minute,NEW.length,NEW.kind) IS DISTINCT FROM
     (OLD.patient_id,OLD.day,OLD.minute,OLD.length,OLD.kind) THEN
    why := 'changed';
  ELSIF NEW.status IN ('cancelled','missed','done','seated') THEN
    why := NEW.status;
  ELSE
    RETURN NEW;
  END IF;
  UPDATE colour_wishes SET ended_at=clock_timestamp(),reason=why,version=version+1
   WHERE clinic_id=NEW.clinic_id AND visit_id=NEW.id AND ended_at IS NULL
     AND (why <> 'seated' OR style IS NULL);
  RETURN NEW;
END $$;
CREATE TRIGGER colour_visit_change AFTER UPDATE OF patient_id,day,minute,length,kind,status ON visits
 FOR EACH ROW EXECUTE FUNCTION finish_visit_colours();

CREATE FUNCTION end_colour_invites() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE colour_wishes SET ended_at=clock_timestamp(),reason='revoked',version=version+1
   WHERE clinic_id=NEW.clinic_id AND link_id=NEW.id AND style IS NULL AND ended_at IS NULL;
  RETURN NEW;
END $$;
CREATE TRIGGER colour_revoke AFTER UPDATE OF revoked_at ON family_links
 FOR EACH ROW WHEN (NEW.revoked_at IS NOT NULL) EXECUTE FUNCTION end_colour_invites();

CREATE FUNCTION archive_colours() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE colour_wishes SET ended_at=clock_timestamp(),reason='archived',version=version+1
   WHERE clinic_id=NEW.clinic_id AND patient_id=NEW.id AND ended_at IS NULL;
  RETURN NEW;
END $$;
CREATE TRIGGER colour_archive AFTER UPDATE OF archived_at ON patients
 FOR EACH ROW WHEN (NEW.archived_at IS NOT NULL) EXECUTE FUNCTION archive_colours();
