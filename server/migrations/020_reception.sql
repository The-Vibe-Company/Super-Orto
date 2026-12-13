ALTER TABLE visits ADD COLUMN ticket integer CHECK(ticket > 0),
  ADD COLUMN called_at timestamptz,
  ADD COLUMN family_arrival boolean NOT NULL DEFAULT false;

CREATE TABLE reception_counters (
 clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
 day date NOT NULL,
 last_ticket integer NOT NULL,
 PRIMARY KEY(clinic_id,day)
);

CREATE TABLE reception_screens (
 clinic_id uuid PRIMARY KEY REFERENCES clinics(id) ON DELETE CASCADE,
 id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
 digest text NOT NULL UNIQUE,
 expires_at timestamptz NOT NULL
);

WITH active AS (
  SELECT id,row_number() OVER (PARTITION BY clinic_id,day ORDER BY arrived_at,minute,id) AS ticket
  FROM visits WHERE status='waiting' AND day=(now() AT TIME ZONE 'Europe/Paris')::date
)
UPDATE visits v SET ticket=a.ticket FROM active a WHERE a.id=v.id;
INSERT INTO reception_counters(clinic_id,day,last_ticket)
 SELECT clinic_id,day,max(ticket) FROM visits WHERE ticket IS NOT NULL GROUP BY clinic_id,day;
CREATE UNIQUE INDEX reception_ticket ON visits(clinic_id,day,ticket) WHERE ticket IS NOT NULL;

CREATE FUNCTION reception_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='waiting' THEN
   IF TG_OP='INSERT' OR OLD.status<>'waiting' OR OLD.day<>NEW.day OR NEW.ticket IS NULL THEN
     INSERT INTO reception_counters(clinic_id,day,last_ticket)
       VALUES(NEW.clinic_id,NEW.day,1)
       ON CONFLICT(clinic_id,day) DO UPDATE SET last_ticket=reception_counters.last_ticket+1
       RETURNING last_ticket INTO NEW.ticket;
     NEW.called_at=NULL;
   END IF;
 ELSE
   NEW.ticket=NULL;
   NEW.called_at=NULL;
   NEW.family_arrival=false;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER reception_visit_change BEFORE INSERT OR UPDATE OF day,status ON visits
 FOR EACH ROW EXECUTE FUNCTION reception_status();
