CREATE TABLE lab_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  visit_id uuid REFERENCES visits(id) ON DELETE SET NULL,
  product text NOT NULL,
  supplier text NOT NULL,
  reference text NOT NULL,
  due date NOT NULL,
  status text NOT NULL CHECK(status IN ('planned','ordered','retry','received','delivered','cancelled')),
  comment text NOT NULL,
  version int NOT NULL DEFAULT 1,
  author_id text REFERENCES "user"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE
);
CREATE INDEX lab_orders_cases ON lab_orders(clinic_id,patient_id,due);
CREATE INDEX lab_orders_visits ON lab_orders(clinic_id,visit_id);

CREATE TABLE supplies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  details jsonb NOT NULL,
  quantity int NOT NULL CHECK(quantity BETWEEN 0 AND 1000000),
  version int NOT NULL DEFAULT 1,
  archived boolean NOT NULL DEFAULT false,
  is_example boolean NOT NULL DEFAULT false,
  UNIQUE(clinic_id,id)
);
CREATE TABLE stock_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  supply_id uuid NOT NULL,
  patient_id uuid,
  author_id text REFERENCES "user"(id) ON DELETE SET NULL,
  delta integer NOT NULL CHECK(delta<>0),
  balance integer NOT NULL CHECK(balance>=0),
  memo text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(clinic_id,supply_id) REFERENCES supplies(clinic_id,id) ON DELETE CASCADE,
  FOREIGN KEY(clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE SET NULL (patient_id)
);
CREATE INDEX recent_stock ON stock_entries(clinic_id,created_at DESC);
CREATE INDEX stock_trace ON stock_entries(clinic_id,patient_id);
