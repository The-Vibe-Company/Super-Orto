ALTER TABLE clinics ADD COLUMN next_purchase int NOT NULL DEFAULT 1;
CREATE TABLE purchases(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
 number int NOT NULL,
 spec jsonb NOT NULL,
 version int NOT NULL DEFAULT 1,
 author_id text REFERENCES "user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 ordered_at timestamptz,
 cancelled_at timestamptz,
 cancellation text NOT NULL DEFAULT '',
 expense_id uuid,
 UNIQUE(clinic_id,id),
 UNIQUE(clinic_id,number),
 FOREIGN KEY (clinic_id,expense_id) REFERENCES expenses(clinic_id,id) ON DELETE SET NULL (expense_id)
);
CREATE TABLE deliveries(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 clinic_id uuid NOT NULL,
 purchase_id uuid NOT NULL,
 position int NOT NULL CHECK(position BETWEEN 0 AND 29),
 amount int NOT NULL CHECK(amount>0),
 item jsonb NOT NULL,
 supply_id uuid,
 author_id text REFERENCES "user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(clinic_id,purchase_id) REFERENCES purchases(clinic_id,id) ON DELETE CASCADE,
 FOREIGN KEY(clinic_id,supply_id) REFERENCES supplies(clinic_id,id) ON DELETE SET NULL (supply_id)
);
CREATE INDEX purchase_deliveries ON deliveries(clinic_id,purchase_id);
