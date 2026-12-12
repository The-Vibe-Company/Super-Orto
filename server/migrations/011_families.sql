CREATE TABLE family_links (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
 digest text UNIQUE NOT NULL,
 created_by text REFERENCES "user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 revoked_at timestamptz,
 UNIQUE(clinic_id,id)
);
CREATE INDEX recent_family_links ON family_links(clinic_id,created_at DESC);
CREATE TABLE family_members (
 ref uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 clinic_id uuid NOT NULL,
 link_id uuid NOT NULL,
 patient_id uuid NOT NULL,
 alias text NOT NULL,
 FOREIGN KEY(clinic_id,link_id) REFERENCES family_links(clinic_id,id) ON DELETE CASCADE,
 FOREIGN KEY(clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE,
 UNIQUE(clinic_id,link_id,patient_id)
);
CREATE INDEX family_patient ON family_members(clinic_id,patient_id);
CREATE TABLE family_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 clinic_id uuid NOT NULL,
 link_id uuid NOT NULL,
 patient_id uuid NOT NULL,
 visit_id uuid REFERENCES visits(id) ON DELETE CASCADE,
 day date,
 minute int,
 kind text NOT NULL CHECK (kind IN ('cancel','move','call')),
 preference text NOT NULL,
 preferred_day date,
 state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','handled','declined','withdrawn','superseded')),
 created_at timestamptz NOT NULL DEFAULT now(),
 answered_at timestamptz,
 answered_by text REFERENCES "user"(id) ON DELETE SET NULL,
 FOREIGN KEY(clinic_id,link_id) REFERENCES family_links(clinic_id,id) ON DELETE CASCADE,
 FOREIGN KEY(clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE,
 CHECK ((visit_id IS NULL) = (kind='call'))
);
CREATE UNIQUE INDEX one_appointment_request ON family_requests(clinic_id,visit_id) WHERE state='pending' AND visit_id IS NOT NULL;
CREATE UNIQUE INDEX one_family_callback ON family_requests(clinic_id,patient_id) WHERE state='pending' AND kind='call';
CREATE INDEX family_inbox ON family_requests(clinic_id,state,created_at DESC);
CREATE INDEX family_answers ON family_requests(clinic_id,link_id,created_at DESC);

-- Apply the same rules for all ways of changing a visit: agenda, request, arrival or visit note.
CREATE FUNCTION follow_family_request() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status NOT IN ('scheduled','confirmed') OR NEW.day<>OLD.day OR NEW.minute<>OLD.minute THEN
   UPDATE family_requests SET state=CASE
     WHEN kind='cancel' AND NEW.status='cancelled' THEN 'handled'
     WHEN kind='move' AND NEW.status IN ('scheduled','confirmed') THEN 'handled'
     ELSE 'superseded' END,
     answered_at=now()
   WHERE clinic_id=NEW.clinic_id AND visit_id=NEW.id AND state='pending';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER family_visit_change AFTER UPDATE OF day,minute,status ON visits
 FOR EACH ROW EXECUTE FUNCTION follow_family_request();
