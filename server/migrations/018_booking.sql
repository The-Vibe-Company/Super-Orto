CREATE TABLE booking_pages (
  clinic_id uuid PRIMARY KEY REFERENCES clinics(id) ON DELETE CASCADE,
  slug uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  published boolean NOT NULL DEFAULT false,
  settings jsonb NOT NULL,
  version int NOT NULL DEFAULT 1,
  expires_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE booking_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES booking_pages(clinic_id) ON DELETE CASCADE,
  digest text NOT NULL UNIQUE,
  applicant jsonb NOT NULL,
  day date NOT NULL,
  minute smallint NOT NULL,
  length smallint NOT NULL,
  chair smallint NOT NULL,
  practitioner_id text NOT NULL,
  state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','withdrawn','approved','declined')),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  version int NOT NULL DEFAULT 1,
  visit_id uuid REFERENCES visits(id) ON DELETE SET NULL,
  patient_id uuid,
  FOREIGN KEY(clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  CHECK ((state='approved')=(patient_id IS NOT NULL))
);
CREATE INDEX booking_requests_desk ON booking_requests(clinic_id,day,minute);
CREATE INDEX booking_requests_agenda ON booking_requests(visit_id);
