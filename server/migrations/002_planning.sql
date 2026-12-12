CREATE TABLE visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id uuid,
  practitioner_id text REFERENCES "user"(id) ON DELETE SET NULL,
  day date NOT NULL,
  minute smallint NOT NULL CHECK (minute BETWEEN 360 AND 1310),
  length smallint NOT NULL CHECK (length BETWEEN 10 AND 960 AND minute+length<=1320),
  chair smallint NOT NULL CHECK (chair BETWEEN 1 AND 6),
  kind text NOT NULL,
  remark text NOT NULL DEFAULT '',
  status text NOT NULL CHECK(status IN ('scheduled','confirmed','waiting','seated','done','missed','cancelled')),
  arrived_at timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE,
  CHECK ((kind='Indisponibilité') = (patient_id IS NULL))
);
CREATE INDEX visits_calendar ON visits(clinic_id,day,minute);
CREATE INDEX visits_patient ON visits(clinic_id,patient_id,day DESC);
CREATE TABLE tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id uuid,
  assignee_id text REFERENCES "user"(id) ON DELETE SET NULL,
  title text NOT NULL,
  category text NOT NULL,
  detail text NOT NULL DEFAULT '',
  urgent boolean NOT NULL DEFAULT false,
  due_on date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  done_at timestamptz,
  version int NOT NULL DEFAULT 1,
  FOREIGN KEY (clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE
);
CREATE INDEX tasks_due ON tasks(clinic_id,due_on);
CREATE INDEX tasks_patient ON tasks(clinic_id, patient_id);
