ALTER TABLE clinics ADD COLUMN next_bill integer NOT NULL DEFAULT 1;

CREATE TABLE bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  quote_id uuid NOT NULL,
  number integer NOT NULL CHECK (number > 0),
  issued_on date NOT NULL,
  author_id text REFERENCES "user"(id) ON DELETE SET NULL,
  parent_id uuid,
  amount integer NOT NULL CHECK (
    (parent_id IS NULL AND amount > 0) OR (parent_id IS NOT NULL AND amount < 0)
  ),
  portions jsonb NOT NULL CHECK (jsonb_array_length(portions) BETWEEN 1 AND 30),
  snapshot jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, number),
  UNIQUE (clinic_id, patient_id, quote_id, id),
  FOREIGN KEY (clinic_id, patient_id, quote_id) REFERENCES quotes(clinic_id, patient_id, id) ON DELETE CASCADE,
  FOREIGN KEY (clinic_id, patient_id, quote_id, parent_id)
    REFERENCES bills(clinic_id, patient_id, quote_id, id) ON DELETE CASCADE
);

CREATE INDEX bills_by_quote ON bills(clinic_id, quote_id);
