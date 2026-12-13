import type { PoolClient } from 'pg'
import { z } from 'zod'
import {
  displacedBy,
  duringAbsence,
  staffHoursSchema,
  type ScheduledItem,
  type StaffHours,
} from '../shared/hours.ts'
import { formatDay, today } from '../shared/dates.ts'
import { idSchema, versionSchema, type Settings } from '../shared/models.ts'
import type { Slot } from '../shared/planning.ts'
import { HttpError } from './http.ts'

type MemberHours = { id: string; schedule: StaffHours | null }
export function attachStaff(s: Settings, rows: MemberHours[]): Settings {
  const staff = rows.flatMap(({ id, schedule }) =>
    schedule ? [{ userId: id, ...staffHoursSchema.parse(schedule) }] : [],
  )
  return staff.length ? { ...s, staff } : s
}
// For writes the clinic must be locked before reading the membership schedules.
export async function withStaff(db: PoolClient, clinicId: string, settings: Settings) {
  const { rows } = await db.query<MemberHours>(
    'SELECT user_id AS id,schedule FROM clinic_members WHERE clinic_id=$1 AND schedule IS NOT NULL',
    [clinicId],
  )
  return attachStaff(settings, rows)
}
export function requirePresence(s: Settings, slot: Slot) {
  if (slot.patientId && duringAbsence(s, slot)) {
    throw new HttpError(
      409,
      'Le praticien est absent le ' +
        formatDay(slot.day) +
        ' sur ce créneau. Choisissez un autre horaire ou un autre praticien.',
    )
  }
}
export const preserveSchema = z
  .array(z.object({ id: idSchema, version: versionSchema }).strict())
  .max(20000)
  .default([])
export async function verifyHours(
  db: PoolClient,
  clinicId: string,
  before: Settings,
  after: Settings,
  preserve: z.output<typeof preserveSchema>,
  person?: string,
) {
  const day = today()
  const { rows } = await db.query<ScheduledItem>(
    `SELECT id,version,status,patient_id AS "patientId",practitioner_id AS "practitionerId",to_char(day,'YYYY-MM-DD') AS day,minute,length
      FROM visits WHERE clinic_id=$1 AND patient_id IS NOT NULL AND day>=$2 AND status IN ('scheduled','confirmed','waiting','seated')
      AND ($3::text IS NULL OR practitioner_id=$3) FOR SHARE`,
    [clinicId, day, person ?? null],
  )
  const affected = displacedBy(rows, before, after, day)
  const confirmed = new Map(preserve.map((item) => [item.id, item.version]))
  if (affected.length !== preserve.length || affected.some((v) => confirmed.get(v.id) !== v.version))
    throw new HttpError(
      409,
      'Des rendez-vous sont concernés par les nouveaux horaires. Actualisez le planning et vérifiez les créneaux avant de valider.',
    )
  return affected.length
}
export function changesText(n: number) {
  return n
    ? ' · ' +
        n +
        (n === 1 ? ' rendez-vous conservé hors horaires' : ' rendez-vous conservés hors horaires')
    : ''
}
