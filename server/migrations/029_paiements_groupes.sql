ALTER TABLE receipts ADD COLUMN bundle_id uuid;
CREATE INDEX receipts_bundle ON receipts(clinic_id,bundle_id) WHERE bundle_id IS NOT NULL;
