CREATE TABLE households (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
 details jsonb NOT NULL,
 version int NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(clinic_id,id)
);
CREATE TABLE household_patients (
 clinic_id uuid NOT NULL,
 household_id uuid NOT NULL,
 patient_id uuid NOT NULL,
 ordinal int NOT NULL CHECK(ordinal >= 0 AND ordinal < 6),
 PRIMARY KEY(clinic_id,household_id,patient_id),
 UNIQUE(clinic_id,household_id,ordinal),
 FOREIGN KEY(clinic_id,household_id) REFERENCES households(clinic_id,id) ON DELETE CASCADE,
 FOREIGN KEY(clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE
);
CREATE INDEX household_membership ON household_patients(clinic_id,patient_id);
-- A link remains an explicit snapshot of patients, never a dynamic view of the household.
ALTER TABLE family_links ADD COLUMN household_id uuid,
 ADD FOREIGN KEY(clinic_id,household_id) REFERENCES households(clinic_id,id)
 DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX links_from_household ON family_links(clinic_id,household_id) WHERE household_id IS NOT NULL;
