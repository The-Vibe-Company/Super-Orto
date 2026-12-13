CREATE TABLE reminder_rules (
  clinic_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  version int NOT NULL DEFAULT 1,
  paused boolean NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  author_id text REFERENCES "user"(id) ON DELETE SET NULL,
  PRIMARY KEY (clinic_id,patient_id),
  FOREIGN KEY(clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE
);

CREATE TABLE reminder_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  clinic_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  visit_id uuid,
  quote_id uuid,
  kind text NOT NULL CHECK (kind IN ('visit','debt','quote')),
  source_version int NOT NULL,
  rule_version int NOT NULL,
  event_day date NOT NULL,
  minute smallint,
  quote_number integer,
  amount integer,
  action text NOT NULL CHECK (action IN ('manual','portal','later','dismiss','reopen')),
  channel text CHECK (channel IN ('phone','sms','email','paper')),
  recipient text CHECK (recipient IN ('patient','guardian')),
  link_id uuid,
  next_on date,
  author_id text REFERENCES "user"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind='visit')=(visit_id IS NOT NULL) AND (kind='visit')=(quote_id IS NULL)),
  CHECK ((action='portal')=(link_id IS NOT NULL) AND (action<>'portal' OR kind='visit')),
  CHECK ((action='manual')=(recipient IS NOT NULL) AND (action='manual')=(channel IS NOT NULL)),
  FOREIGN KEY(clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE,
  FOREIGN KEY(clinic_id,visit_id) REFERENCES visits(clinic_id,id) ON DELETE CASCADE,
  FOREIGN KEY(clinic_id,patient_id,quote_id) REFERENCES quotes(clinic_id,patient_id,id) ON DELETE CASCADE,
  FOREIGN KEY(clinic_id,link_id,patient_id) REFERENCES family_members(clinic_id,link_id,patient_id) ON DELETE CASCADE
);
CREATE INDEX reminder_by_visit ON reminder_events (clinic_id,visit_id,seq DESC) WHERE visit_id IS NOT NULL;
CREATE INDEX reminder_by_quote ON reminder_events (clinic_id,quote_id,seq DESC) WHERE quote_id IS NOT NULL;
CREATE INDEX reminder_by_patient ON reminder_events(clinic_id,patient_id,seq DESC);
