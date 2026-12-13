ALTER TABLE letters
 ADD COLUMN copy_id uuid,
 ADD COLUMN reply_due date,
 ADD UNIQUE (clinic_id,patient_id,id),
 ADD FOREIGN KEY(clinic_id,patient_id,copy_id) REFERENCES patient_files(clinic_id,patient_id,id)
   ON DELETE SET NULL (copy_id) DEFERRABLE INITIALLY DEFERRED;
CREATE UNIQUE INDEX one_letter_per_copy ON letters(clinic_id,patient_id,copy_id) WHERE copy_id IS NOT NULL;
CREATE TABLE letter_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 clinic_id uuid NOT NULL,
 patient_id uuid NOT NULL,
 letter_id uuid NOT NULL,
 actor_id text REFERENCES "user"(id) ON DELETE SET NULL,
 kind text NOT NULL CHECK(kind IN ('delivered','followup','answered')),
 happened_on date NOT NULL,
 channel text NOT NULL,
 memo text NOT NULL,
 file_id uuid,
 file_title text,
 reply_by date,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(clinic_id,patient_id,letter_id) REFERENCES letters(clinic_id,patient_id,id) ON DELETE CASCADE,
 FOREIGN KEY(clinic_id,patient_id,file_id) REFERENCES patient_files(clinic_id,patient_id,id)
   ON DELETE SET NULL (file_id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX letter_log ON letter_events(clinic_id,letter_id,created_at DESC);
CREATE INDEX letter_attachments ON letter_events(clinic_id,patient_id,file_id) WHERE file_id IS NOT NULL;
