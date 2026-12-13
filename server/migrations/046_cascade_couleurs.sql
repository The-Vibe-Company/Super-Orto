-- An owner can both record and review the same palette. Deleting the
-- account sets both authors to NULL and deletes the visit, patient and
-- link. Check the remaining references at the end of that transaction.
ALTER TABLE colour_wishes
  ALTER CONSTRAINT colour_wishes_clinic_id_visit_id_fkey DEFERRABLE INITIALLY DEFERRED,
  ALTER CONSTRAINT colour_wishes_clinic_id_patient_id_fkey DEFERRABLE INITIALLY DEFERRED,
  ALTER CONSTRAINT colour_wishes_clinic_id_link_id_patient_id_fkey DEFERRABLE INITIALLY DEFERRED,
  ALTER CONSTRAINT colour_wishes_author_id_fkey DEFERRABLE INITIALLY DEFERRED,
  ALTER CONSTRAINT colour_wishes_reviewer_id_fkey DEFERRABLE INITIALLY DEFERRED;
