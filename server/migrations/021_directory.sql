CREATE TABLE correspondents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
 data jsonb NOT NULL,
 lookup text NOT NULL,
 version int NOT NULL DEFAULT 1,
 is_example boolean NOT NULL DEFAULT false,
 archived_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(clinic_id,id)
);
CREATE UNIQUE INDEX active_correspondents ON correspondents(clinic_id,lookup) WHERE archived_at IS NULL;
ALTER TABLE patients ADD COLUMN referrer_id uuid;
ALTER TABLE patients ADD FOREIGN KEY (clinic_id,referrer_id) REFERENCES correspondents(clinic_id,id)
 ON DELETE SET NULL (referrer_id) DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX directory_patients ON patients(clinic_id,referrer_id) WHERE referrer_id IS NOT NULL;
