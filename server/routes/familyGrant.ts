import { createHash } from 'node:crypto'
import type { PoolClient } from 'pg'
import { HttpError } from '../http.ts'
import { scheduleLock } from './planning.ts'
export const digest = (key: string) => createHash('sha256').update(key).digest('hex')
export const unavailable = () =>
  new HttpError(410, 'Ce lien est expiré ou a été désactivé. Demandez un nouveau lien au cabinet.')
export type Grant = { id: string; clinicId: string; expiresAt: string; name: string; settings: unknown }
export async function grant(db: PoolClient, key: string, lock = true): Promise<Grant> {
  if (lock) {
    const first = await db.query(
      'SELECT clinic_id FROM family_links WHERE digest=$1 AND revoked_at IS NULL AND expires_at>now()',
      [digest(key)],
    )
    if (!first.rowCount) throw unavailable()
    await scheduleLock(db, first.rows[0].clinic_id)
  }
  const {
    rows: [result],
  } = await db.query<Grant>(
    `SELECT l.id,l.clinic_id AS "clinicId",l.expires_at AS "expiresAt",c.name,c.settings
    FROM family_links l JOIN clinics c ON c.id=l.clinic_id
    WHERE l.digest=$1 AND l.revoked_at IS NULL AND l.expires_at>clock_timestamp()`,
    [digest(key)],
  )
  if (!result) throw unavailable()
  return result
}
export async function familyLog(db: PoolClient, clinicId: string, patientId: string, action: string) {
  await db.query('INSERT INTO events(clinic_id,patient_id,action) VALUES($1,$2,$3)', [
    clinicId,
    patientId,
    'Famille · ' + action,
  ])
}
