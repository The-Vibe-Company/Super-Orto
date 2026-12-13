ALTER TABLE import_runs DROP CONSTRAINT import_runs_kind_check;
ALTER TABLE import_runs ADD CONSTRAINT import_runs_kind_check
  CHECK(kind IN ('profiles','notes','visits','files'));
ALTER TABLE patient_files ADD COLUMN import_id uuid,
  ADD FOREIGN KEY(clinic_id,import_id) REFERENCES import_runs(clinic_id,id) DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX imported_files ON patient_files(clinic_id,import_id) WHERE import_id IS NOT NULL;
