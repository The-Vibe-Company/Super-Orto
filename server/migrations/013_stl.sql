ALTER TABLE patient_files DROP CONSTRAINT patient_files_mime_check;
ALTER TABLE patient_files ADD CONSTRAINT patient_files_format CHECK
  (mime IN ('application/pdf','image/jpeg','image/webp','image/png','model/stl'));
ALTER TABLE patient_files ADD CONSTRAINT model_classification CHECK
  (mime <> 'model/stl' OR category = 'Modèle');
