ALTER TABLE tasks ADD COLUMN availability jsonb;
CREATE TABLE visit_offers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 clinic_id uuid NOT NULL,
 patient_id uuid NOT NULL,
 link_id uuid NOT NULL,
 task_id uuid REFERENCES tasks(id) ON DELETE CASCADE,
 task_version int,
 choices jsonb NOT NULL,
 status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','booked','declined','revoked')),
 created_by text REFERENCES "user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 booked_visit uuid REFERENCES visits(id) ON DELETE SET NULL,
 FOREIGN KEY(clinic_id,link_id,patient_id) REFERENCES family_members(clinic_id,link_id,patient_id) ON DELETE CASCADE,
 CHECK ((task_id IS NULL)=(task_version IS NULL))
);
CREATE INDEX offers_family ON visit_offers(clinic_id,link_id,patient_id);
CREATE INDEX offers_inbox ON visit_offers(clinic_id,created_at DESC);
CREATE INDEX offers_waitlist ON visit_offers(task_id) WHERE status='open';

CREATE FUNCTION close_obsolete_offers() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE visit_offers SET status='revoked' WHERE task_id=NEW.id AND status='open' AND (NEW.done_at IS NOT NULL OR task_version<>NEW.version);
 RETURN NEW;
END $$;
CREATE TRIGGER family_offer_change AFTER UPDATE ON tasks
 FOR EACH ROW EXECUTE FUNCTION close_obsolete_offers();

CREATE FUNCTION close_family_offers() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE visit_offers SET status='revoked' WHERE link_id=NEW.id AND status='open' AND NEW.revoked_at IS NOT NULL;
 RETURN NEW;
END $$;
CREATE TRIGGER family_offer_end AFTER UPDATE OF revoked_at ON family_links
 FOR EACH ROW EXECUTE FUNCTION close_family_offers();
