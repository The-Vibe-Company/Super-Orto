-- Invalidation only. No patient information, labels or record identifiers in notifications.
CREATE FUNCTION notify_cabinet() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_notify('super_orto_updates',NEW.clinic_id::text);
 RETURN NEW;
END $$;
CREATE TRIGGER notify_after_activity AFTER INSERT ON events
 FOR EACH ROW EXECUTE FUNCTION notify_cabinet();
