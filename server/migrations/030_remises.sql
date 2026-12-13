ALTER TABLE clinics ADD COLUMN next_deposit int NOT NULL DEFAULT 1;
ALTER TABLE receipts ADD CONSTRAINT receipt_clinic UNIQUE(clinic_id,id);
CREATE TABLE deposits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  number int NOT NULL,
  day date NOT NULL,
  method text NOT NULL,
  reference text NOT NULL,
  expected bigint NOT NULL CHECK(expected>0),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','matched','disputed','cancelled')),
  posted_on date,
  amount bigint,
  note text NOT NULL DEFAULT '',
  cancellation text NOT NULL DEFAULT '',
  author_id text REFERENCES "user"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  version int NOT NULL DEFAULT 1,
  UNIQUE(clinic_id,number),
  UNIQUE(clinic_id,id),
  CHECK (posted_on IS NULL OR posted_on>=day),
  CHECK (amount IS NULL OR amount>=0),
  CHECK (status='cancelled' OR (status='pending' AND posted_on IS NULL AND amount IS NULL)
    OR (status IN ('matched','disputed') AND posted_on IS NOT NULL AND amount IS NOT NULL AND (status='matched')=(amount=expected)))
);
CREATE TABLE deposit_items (
  clinic_id uuid NOT NULL,
  deposit_id uuid NOT NULL,
  receipt_id uuid NOT NULL,
  released boolean NOT NULL DEFAULT false,
  PRIMARY KEY(clinic_id,deposit_id,receipt_id),
  FOREIGN KEY(clinic_id,deposit_id) REFERENCES deposits(clinic_id,id) ON DELETE CASCADE,
  FOREIGN KEY(clinic_id,receipt_id) REFERENCES receipts(clinic_id,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX one_active_deposit ON deposit_items(clinic_id,receipt_id) WHERE NOT released;
