ALTER TABLE clinics ADD COLUMN next_quote int NOT NULL DEFAULT 1;
ALTER TABLE clinics ADD COLUMN next_payment int NOT NULL DEFAULT 1;

CREATE TABLE quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  number int NOT NULL,
  version int NOT NULL DEFAULT 1,
  title text NOT NULL,
  issued_on date NOT NULL,
  items jsonb NOT NULL,
  schedule jsonb NOT NULL,
  comment text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','sent','accepted','declined','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clinic_id,number),
  UNIQUE (clinic_id,patient_id,id),
  FOREIGN KEY (clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE
);

CREATE TABLE receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  quote_id uuid NOT NULL,
  number int NOT NULL,
  author_id text REFERENCES "user"(id) ON DELETE SET NULL,
  paid_on date NOT NULL,
  amount int NOT NULL,
  method text NOT NULL,
  payer text NOT NULL,
  memo text NOT NULL DEFAULT '',
  reversal_of uuid UNIQUE REFERENCES receipts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(clinic_id,number),
  CHECK ((reversal_of IS NULL AND amount>0) OR (reversal_of IS NOT NULL AND amount<0)),
  FOREIGN KEY(clinic_id,patient_id,quote_id) REFERENCES quotes(clinic_id,patient_id,id) ON DELETE CASCADE
);
CREATE INDEX payments_per_quote ON receipts(clinic_id,quote_id);
CREATE INDEX payments_per_day ON receipts(clinic_id,paid_on DESC);

CREATE TABLE cash_closures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  day date NOT NULL,
  author_id text REFERENCES "user"(id) ON DELETE SET NULL,
  expected bigint NOT NULL,
  count int NOT NULL,
  cash_count bigint,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  reopened_at timestamptz
);
CREATE UNIQUE INDEX one_daily_closure ON cash_closures(clinic_id,day) WHERE reopened_at IS NULL;
