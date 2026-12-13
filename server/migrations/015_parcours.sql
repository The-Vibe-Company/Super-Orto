CREATE TABLE care_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  author_id text REFERENCES "user"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL CHECK(kind IN ('milestone','delivery','progress')),
  day date NOT NULL,
  data jsonb NOT NULL,
  series uuid,
  done_on date,
  done_by text REFERENCES "user"(id) ON DELETE SET NULL,
  withdrawn_at timestamptz,
  withdrawn_by text REFERENCES "user"(id) ON DELETE SET NULL,
  version int NOT NULL DEFAULT 1,
  CHECK (done_on IS NULL OR kind='milestone'),
  CHECK (series IS NULL OR kind='milestone'),
  CHECK (kind=data->>'kind'),
  FOREIGN KEY (clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE
);
CREATE INDEX patient_care ON care_items(clinic_id,patient_id,day,created_at);
CREATE INDEX upcoming_care ON care_items(clinic_id,day)
  WHERE kind='milestone' AND done_on IS NULL AND withdrawn_at IS NULL;
