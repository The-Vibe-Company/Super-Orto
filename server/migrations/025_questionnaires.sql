CREATE TABLE form_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
 spec jsonb NOT NULL,
 version int NOT NULL DEFAULT 1
);
CREATE INDEX templates_for_clinic ON form_templates(clinic_id);

CREATE TABLE questionnaires (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 clinic_id uuid NOT NULL,
 patient_id uuid NOT NULL,
 link_id uuid,
 digest text UNIQUE,
 spec jsonb NOT NULL,
 answers jsonb,
 expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 submitted_at timestamptz,
 reviewed_at timestamptz,
 reviewer text,
 cancelled_at timestamptz,
 version int NOT NULL DEFAULT 1,
 FOREIGN KEY(clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE,
 FOREIGN KEY(clinic_id,link_id) REFERENCES family_links(clinic_id,id) ON DELETE CASCADE,
 CHECK(link_id IS NULL OR digest IS NULL),
 CHECK((answers IS NULL)=(submitted_at IS NULL)),
 CHECK(submitted_at IS NULL OR cancelled_at IS NULL)
);
CREATE INDEX questionnaires_patient ON questionnaires(clinic_id,patient_id,created_at DESC);
CREATE INDEX questionnaires_link ON questionnaires(clinic_id,link_id);
