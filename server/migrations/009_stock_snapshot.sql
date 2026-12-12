-- A reprint must describe the lot as it was when the item was issued.
ALTER TABLE stock_entries ADD COLUMN snapshot jsonb;
UPDATE stock_entries e SET snapshot=s.details FROM supplies s
  WHERE s.clinic_id=e.clinic_id AND s.id=e.supply_id;
ALTER TABLE stock_entries ALTER COLUMN snapshot SET NOT NULL;
