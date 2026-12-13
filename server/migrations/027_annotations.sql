ALTER TABLE patient_files ADD CONSTRAINT patient_file_scope UNIQUE (clinic_id,patient_id,id);

CREATE TABLE photo_annotations (
  clinic_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  file_id uuid NOT NULL,
  revision integer NOT NULL CHECK (revision>0),
  author_id text REFERENCES "user"(id) ON DELETE SET NULL,
  title text NOT NULL,
  notes text NOT NULL,
  marks jsonb NOT NULL CHECK (jsonb_typeof(marks)='array'),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (clinic_id,patient_id,file_id,revision),
  FOREIGN KEY (clinic_id,patient_id,file_id) REFERENCES patient_files(clinic_id,patient_id,id) ON DELETE CASCADE
);
