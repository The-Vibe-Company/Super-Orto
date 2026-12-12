CREATE TABLE invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  email text NOT NULL CHECK (email = lower(email)),
  role text NOT NULL CHECK (role IN ('practitioner', 'assistant')),
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days',
  closed_at timestamptz
);
CREATE UNIQUE INDEX one_open_invitation ON invitations(clinic_id,email) WHERE closed_at IS NULL;
CREATE INDEX personal_invitations ON invitations(email,expires_at) WHERE closed_at IS NULL;
CREATE INDEX daily_invitations ON invitations(clinic_id,issued_at);
