ALTER TABLE visits ADD CONSTRAINT visits_in_clinic UNIQUE (clinic_id,id);
CREATE TABLE visit_briefings (
  clinic_id uuid NOT NULL,
  visit_id uuid NOT NULL,
  version int NOT NULL DEFAULT 1,
  reviewed_by text REFERENCES "user"(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  PRIMARY KEY (clinic_id,visit_id),
  FOREIGN KEY (clinic_id,visit_id) REFERENCES visits(clinic_id,id) ON DELETE CASCADE
);

-- A review concerns the preparation of a specific visit. A simple check-in preserves it.
CREATE FUNCTION invalidate_briefing() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE visit_briefings SET reviewed_at=NULL,reviewed_by=NULL,version=version+1
 WHERE clinic_id=NEW.clinic_id AND visit_id=NEW.id AND reviewed_at IS NOT NULL;
 RETURN NEW;
END $$;
CREATE TRIGGER briefing_schedule_update AFTER UPDATE ON visits
 FOR EACH ROW WHEN (
   OLD.patient_id IS DISTINCT FROM NEW.patient_id OR OLD.practitioner_id IS DISTINCT FROM NEW.practitioner_id
   OR OLD.chair<>NEW.chair OR OLD.day<>NEW.day OR OLD.minute<>NEW.minute OR OLD.length<>NEW.length
   OR OLD.kind<>NEW.kind OR OLD.remark<>NEW.remark OR NEW.status IN ('cancelled','missed')
 ) EXECUTE FUNCTION invalidate_briefing();
