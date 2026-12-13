CREATE TABLE letter_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
 name text NOT NULL,
 subject text NOT NULL,
 body text NOT NULL,
 version int NOT NULL DEFAULT 1
);
CREATE INDEX letter_template_list ON letter_templates(clinic_id);
CREATE TABLE letters (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 clinic_id uuid NOT NULL,
 patient_id uuid NOT NULL,
 contact_id uuid,
 info jsonb NOT NULL,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','ready','delivered','answered','void')),
 approved_at timestamptz,
 approved_by text,
 delivered_at timestamptz,
 answered_at timestamptz,
 void_reason text,
 version int NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE,
 FOREIGN KEY(clinic_id,contact_id) REFERENCES correspondents(clinic_id,id) ON DELETE SET NULL (contact_id)
 DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX letters_by_patient ON letters(clinic_id,patient_id,updated_at DESC);
CREATE INDEX letters_by_contact ON letters(clinic_id,contact_id);
