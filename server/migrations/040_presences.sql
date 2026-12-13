-- Tied to the membership: leaving the practice also drops the personal timetable.
-- Absences are time intervals only. There is intentionally no free-text reason.
ALTER TABLE clinic_members ADD COLUMN schedule jsonb;
ALTER TABLE clinic_members ADD CONSTRAINT schedule_object
  CHECK(schedule IS NULL OR jsonb_typeof(schedule)='object');
