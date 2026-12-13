-- Plusieurs actions d’un même praticien peuvent référencer la même ligne.
-- Lors de la suppression d’un cabinet, PostgreSQL peut effacer le patient
-- avant de terminer les mises à NULL des auteurs de cette ligne.
ALTER TABLE care_items
  ALTER CONSTRAINT care_items_clinic_id_patient_id_fkey DEFERRABLE INITIALLY DEFERRED,
  ALTER CONSTRAINT care_items_author_id_fkey DEFERRABLE INITIALLY DEFERRED,
  ALTER CONSTRAINT care_items_done_by_fkey DEFERRABLE INITIALLY DEFERRED,
  ALTER CONSTRAINT care_items_withdrawn_by_fkey DEFERRABLE INITIALLY DEFERRED;
