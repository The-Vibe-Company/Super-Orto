-- Administrative handoff after a completed, in-office session. A visit
-- changed or reassigned since then gets its own, independent handoff.
CREATE TABLE departure_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  clinic_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  visit_id uuid NOT NULL,
  visit_version integer NOT NULL,
  action text NOT NULL CHECK (action IN ('take','release','finish','reopen')),
  author_id text REFERENCES "user"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz,
  next_day date,
  next_minute smallint,
  due bigint,
  reminder_on date,
  task_id uuid REFERENCES tasks(id) ON DELETE SET NULL,
  CHECK ((action='take')=(expires_at IS NOT NULL)),
  CHECK ((action='finish')=(due IS NOT NULL) AND due>=0),
  CHECK ((next_day IS NULL)=(next_minute IS NULL)),
  CHECK (action='finish' OR (next_day IS NULL AND reminder_on IS NULL AND task_id IS NULL)),
  FOREIGN KEY(clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE,
  FOREIGN KEY(clinic_id,visit_id) REFERENCES visits(clinic_id,id) ON DELETE CASCADE
);
CREATE INDEX departure_latest ON departure_events(clinic_id,visit_id,visit_version,seq DESC);
CREATE INDEX departure_patient ON departure_events(clinic_id,patient_id,seq DESC);
CREATE INDEX departure_task ON departure_events(task_id) WHERE task_id IS NOT NULL;
