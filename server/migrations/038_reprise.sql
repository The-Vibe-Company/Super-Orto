CREATE TABLE import_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  created_by text REFERENCES "user"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL CHECK(kind IN ('profiles','notes','visits')),
  total int NOT NULL CHECK(total BETWEEN 1 AND 500),
  UNIQUE(clinic_id,id)
);
CREATE INDEX recent_imports ON import_runs(clinic_id,created_at DESC);
ALTER TABLE patients ADD COLUMN source_ref text,
 ADD COLUMN import_id uuid,
 ADD FOREIGN KEY(clinic_id,import_id) REFERENCES import_runs(clinic_id,id) DEFERRABLE INITIALLY DEFERRED;
CREATE UNIQUE INDEX one_source_ref ON patients(clinic_id,source_ref) WHERE source_ref IS NOT NULL;
CREATE INDEX imported_profiles ON patients(clinic_id,import_id) WHERE import_id IS NOT NULL;
ALTER TABLE notes ADD COLUMN source_author text,
 ADD COLUMN import_id uuid,
 ADD FOREIGN KEY(clinic_id,import_id) REFERENCES import_runs(clinic_id,id) DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX imported_notes ON notes(clinic_id,import_id) WHERE import_id IS NOT NULL;
ALTER TABLE visits ADD COLUMN import_id uuid,
 ADD FOREIGN KEY(clinic_id,import_id) REFERENCES import_runs(clinic_id,id) DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX imported_visits ON visits(clinic_id,import_id) WHERE import_id IS NOT NULL;
