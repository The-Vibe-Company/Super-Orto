-- Store the offsets agreed for this appointment. A later change to a reason
-- never changes time reserved on the calendar. NULL reserves the whole slot.
ALTER TABLE visits ADD COLUMN passages jsonb,
 ADD CONSTRAINT visits_assigned_passages CHECK (
   passages IS NULL OR (
     patient_id IS NOT NULL AND practitioner_id IS NOT NULL
     AND jsonb_typeof(passages)='array' AND jsonb_array_length(passages) BETWEEN 1 AND 96
   )
 );

-- Preserve appointments when removing a member or deleting a user account
-- (the FK on visits.practitioner_id uses ON DELETE SET NULL).
CREATE FUNCTION clear_unassigned_passages() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 NEW.passages=NULL;
 RETURN NEW;
END $$;
CREATE TRIGGER clear_unassigned_passages BEFORE UPDATE OF practitioner_id ON visits
 FOR EACH ROW WHEN (NEW.practitioner_id IS NULL AND OLD.practitioner_id IS NOT NULL)
 EXECUTE FUNCTION clear_unassigned_passages();

CREATE TRIGGER briefing_passages_update AFTER UPDATE OF passages ON visits
 FOR EACH ROW WHEN (OLD.passages IS DISTINCT FROM NEW.passages)
 EXECUTE FUNCTION invalidate_briefing();
