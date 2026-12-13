ALTER TABLE tasks
 ADD COLUMN started_at timestamptz,
 ADD COLUMN series_id uuid,
 ADD COLUMN series_position smallint,
 ADD COLUMN series_length smallint,
 ADD COLUMN cadence text,
 ADD CONSTRAINT task_recurrence CHECK (
 (series_id IS NULL AND series_position IS NULL AND series_length IS NULL AND cadence IS NULL)
 OR (series_id IS NOT NULL AND series_position IS NOT NULL AND series_length IS NOT NULL AND cadence IS NOT NULL
 AND series_position BETWEEN 1 AND series_length AND series_length BETWEEN 2 AND 52
 AND cadence IN ('week','fortnight','month','quarter','year'))
 );
CREATE UNIQUE INDEX task_occurrence ON tasks(clinic_id,series_id,series_position) WHERE series_id IS NOT NULL;
