CREATE TABLE quote_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  spec jsonb NOT NULL CHECK (jsonb_typeof(spec) = 'object'),
  version integer NOT NULL DEFAULT 1,
  archived boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX quote_templates_by_clinic ON quote_templates(clinic_id,archived,updated_at DESC);
