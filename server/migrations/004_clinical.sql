CREATE TABLE chart_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  author_id text REFERENCES "user"(id) ON DELETE SET NULL,
  version int NOT NULL,
  teeth smallint[] NOT NULL,
  marking text NOT NULL,
  detail text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clinic_id,patient_id,version),
  FOREIGN KEY (clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE
);

CREATE TABLE note_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  name text NOT NULL,
  title text NOT NULL DEFAULT '',
  category text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(clinic_id,name)
);
