ALTER TABLE clinics ADD COLUMN next_count int NOT NULL DEFAULT 1;
CREATE TABLE inventory_counts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
 number int NOT NULL,
 memo text NOT NULL,
 author_id text REFERENCES "user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(clinic_id,id),
 UNIQUE(clinic_id,number)
);
CREATE TABLE counted_supplies (
 clinic_id uuid NOT NULL,
 count_id uuid NOT NULL,
 supply_id uuid NOT NULL,
 snapshot jsonb NOT NULL,
 expected int NOT NULL CHECK(expected>=0),
 actual int NOT NULL CHECK(actual BETWEEN 0 AND 1000000),
 PRIMARY KEY(clinic_id,count_id,supply_id),
 FOREIGN KEY(clinic_id,count_id) REFERENCES inventory_counts(clinic_id,id) ON DELETE CASCADE,
 FOREIGN KEY(clinic_id,supply_id) REFERENCES supplies(clinic_id,id) ON DELETE CASCADE
);
