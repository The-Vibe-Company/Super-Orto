CREATE TABLE routine_templates (
  clinic_id uuid PRIMARY KEY REFERENCES clinics(id) ON DELETE CASCADE,
  items jsonb NOT NULL,
  version int NOT NULL
);
CREATE TABLE routine_days (
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  day date NOT NULL,
  items jsonb NOT NULL,
  checks jsonb NOT NULL,
  template_version int NOT NULL,
  PRIMARY KEY (clinic_id,day)
);
