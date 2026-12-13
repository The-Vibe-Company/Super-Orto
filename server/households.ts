import type { PoolClient } from 'pg'
import { conflict, absent, HttpError } from './http.ts'

// All writes, including the creation of a share, are serialized by the clinic lock.
export async function lockedHousehold(
  db: PoolClient,
  clinicId: string,
  ref: { id: string; version: number },
  subset?: string[],
) {
  const {
    rows: [home],
  } = await db.query<{ version: number; ids: string[] }>(
    `SELECT version, ARRAY(SELECT patient_id FROM household_patients m WHERE m.clinic_id=h.clinic_id AND m.household_id=h.id ORDER BY ordinal) AS ids
    FROM households h WHERE h.clinic_id=$1 AND h.id=$2 FOR UPDATE`,
    [clinicId, ref.id],
  )
  if (!home) throw absent()
  if (home.version !== ref.version) throw conflict()
  if (subset?.some((id) => !home.ids.includes(id)))
    throw new HttpError(422, 'Vérifiez les membres de ce foyer.')
  return home.ids
}
export async function closeHouseholdLinks(db: PoolClient, clinicId: string, id: string, detach = false) {
  return db.query(
    `UPDATE family_links SET revoked_at=coalesce(revoked_at,now()),
    household_id=CASE WHEN $3 THEN NULL ELSE household_id END
    WHERE clinic_id=$1 AND household_id=$2 AND ($3 OR (revoked_at IS NULL AND expires_at>now()))`,
    [clinicId, id, detach],
  )
}

export async function onPatientRemoval(
  db: PoolClient,
  clinicId: string,
  patientId: string | null,
  permanent: boolean,
) {
  const { rows } = await db.query<{ id: string; empty: boolean }>(
    `WITH members AS (SELECT m.household_id AS id,
      CASE WHEN $2::uuid IS NULL THEN p.is_example ELSE m.patient_id=$2 END AS affected
      FROM household_patients m JOIN patients p ON p.clinic_id=m.clinic_id AND p.id=m.patient_id
      WHERE m.clinic_id=$1)
    SELECT id,bool_and(affected) AS empty FROM members GROUP BY id HAVING bool_or(affected)`,
    [clinicId, patientId],
  )
  for (const { id, empty } of rows) {
    const remove = empty && permanent
    await closeHouseholdLinks(db, clinicId, id, remove)
    await db.query(
      remove
        ? 'DELETE FROM households WHERE clinic_id=$1 AND id=$2'
        : 'UPDATE households SET version=version+1,updated_at=now() WHERE clinic_id=$1 AND id=$2',
      [clinicId, id],
    )
  }
}
