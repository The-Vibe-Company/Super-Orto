ALTER TABLE lab_orders
 ADD COLUMN tracking text NOT NULL DEFAULT '',
 ADD COLUMN lot text NOT NULL DEFAULT '',
 ADD COLUMN serial text NOT NULL DEFAULT '',
 ADD CONSTRAINT lab_order_clinic UNIQUE(clinic_id,patient_id,id);

CREATE TABLE lab_changes (
 clinic_id uuid NOT NULL,
 patient_id uuid NOT NULL,
 order_id uuid NOT NULL,
 version int NOT NULL,
 data jsonb NOT NULL,
 author_id text REFERENCES "user"(id) ON DELETE SET NULL,
 changed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(clinic_id,order_id,version),
 FOREIGN KEY(clinic_id,patient_id,order_id) REFERENCES lab_orders(clinic_id,patient_id,id) ON DELETE CASCADE
);
CREATE INDEX lab_case_changes ON lab_changes(clinic_id,patient_id);
CREATE FUNCTION lab_snapshot(o lab_orders) RETURNS jsonb LANGUAGE SQL STABLE AS $$
 SELECT jsonb_build_object('patientId',o.patient_id,'visitId',o.visit_id,'product',o.product,
 'supplier',o.supplier,'reference',o.reference,'status',o.status,'due',to_char(o.due,'YYYY-MM-DD'),
 'lot',o.lot,'serial',o.serial,'tracking',o.tracking,'comment',o.comment)
$$;
INSERT INTO lab_changes(clinic_id,patient_id,order_id,version,data,author_id,changed_at)
 SELECT o.clinic_id,o.patient_id,o.id,o.version,lab_snapshot(o),o.author_id,o.updated_at FROM lab_orders o;
CREATE FUNCTION log_lab_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO lab_changes(clinic_id,patient_id,order_id,version,data,author_id,changed_at)
 VALUES(NEW.clinic_id,NEW.patient_id,NEW.id,NEW.version,lab_snapshot(NEW),NEW.author_id,NEW.updated_at);
 RETURN NEW;
END $$;
CREATE TRIGGER lab_revision AFTER INSERT OR UPDATE OF version ON lab_orders FOR EACH ROW EXECUTE FUNCTION log_lab_change();
