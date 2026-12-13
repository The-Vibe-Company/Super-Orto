CREATE TABLE expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  details jsonb NOT NULL,
  due_on date NOT NULL,
  paid_on date,
  method text,
  series uuid,
  sequence int NOT NULL,
  total int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  author_id text REFERENCES "user"(id) ON DELETE SET NULL,
  voided_at timestamptz,
  reason text NOT NULL DEFAULT '',
  is_example boolean NOT NULL DEFAULT false,
  version int NOT NULL DEFAULT 1,
  CHECK ((paid_on IS NULL)=(method IS NULL)),
  CHECK (total BETWEEN 1 AND 36 AND sequence BETWEEN 1 AND total),
  CHECK ((series IS NULL)=(total=1)),
  UNIQUE (clinic_id,series,sequence),
  UNIQUE (clinic_id,id)
);
CREATE INDEX expense_due ON expenses(clinic_id,due_on);
CREATE TABLE expense_files (
  expense_id uuid PRIMARY KEY,
  clinic_id uuid NOT NULL,
  mime text NOT NULL CHECK(mime IN ('application/pdf','image/webp','image/jpeg','image/png')),
  size integer NOT NULL CHECK(size BETWEEN 1 AND 8388608),
  original bytea NOT NULL,
  FOREIGN KEY(clinic_id,expense_id) REFERENCES expenses(clinic_id,id) ON DELETE CASCADE
);
CREATE INDEX expense_storage ON expense_files(clinic_id);
