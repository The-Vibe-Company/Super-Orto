CREATE TABLE contact_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  author_id text REFERENCES "user"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  outcome text NOT NULL CHECK(outcome IN ('reached','unanswered','voicemail','callback','incorrect','resume')),
  target text NOT NULL CHECK(target IN ('patient','guardian','other','none')),
  memo text NOT NULL DEFAULT '',
  resume_on date,
  next_check text NOT NULL,
  stage text NOT NULL,
  FOREIGN KEY(clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE
);
CREATE INDEX recent_calls ON contact_events(clinic_id,patient_id,created_at DESC);
CREATE INDEX calls_by_time ON contact_events(clinic_id,created_at DESC);

CREATE TABLE contact_claims (
  clinic_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  user_id text NOT NULL,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY(clinic_id,patient_id),
  FOREIGN KEY(clinic_id,user_id) REFERENCES clinic_members(clinic_id,user_id) ON DELETE CASCADE,
  FOREIGN KEY(clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE
);
