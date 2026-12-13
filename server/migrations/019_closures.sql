ALTER TABLE visits ADD COLUMN closure_id uuid CHECK (closure_id IS NULL OR patient_id IS NULL);
CREATE INDEX visits_closures ON visits(clinic_id,closure_id,day) WHERE closure_id IS NOT NULL;
