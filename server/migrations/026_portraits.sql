-- Existing, unrenamed example records get the same optional illustration as a fresh trial.
WITH illustrations AS (
 SELECT name, position FROM unnest(ARRAY[
   'Jade Martin','Sacha Robin','Lou Colin','Alice Petit','Léon Bernard','Tom Robert',
   'Louise Moreau','Inès Masson','Gabriel Henry','Ambre Michel','Lina Dupuis','Oscar Huet',
   'Anna Dumont','Max Noël','Yanis Simon','Zoé Martin'
 ]) WITH ORDINALITY AS i(name,position)
)
UPDATE patients p
SET profile=jsonb_set(p.profile, '{portrait}', to_jsonb(i.position)), version=p.version+1
FROM illustrations i
WHERE p.is_example AND NOT (p.profile ? 'portrait')
  AND (p.profile->>'firstName')||' '||(p.profile->>'lastName')=i.name;
