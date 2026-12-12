CREATE TABLE patient_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  author_id text REFERENCES "user"(id) ON DELETE SET NULL,
  title text NOT NULL,
  category text NOT NULL,
  file_date date NOT NULL,
  mime text NOT NULL CHECK(mime IN ('application/pdf','image/jpeg','image/webp','image/png')),
  size integer NOT NULL CHECK(size>0 AND size<=8388608),
  original bytea NOT NULL,
  preview bytea,
  display bytea,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE
);
CREATE INDEX files_per_case ON patient_files(clinic_id,patient_id,file_date DESC,created_at DESC);
