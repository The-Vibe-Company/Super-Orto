import { requireReason } from '../reasons.ts'
import { groupSchema } from '../../shared/groupVisits.ts'
import { stillFuture } from '../../shared/family.ts'
import { inOpeningHours, type Visit } from '../../shared/planning.ts'
import { Router } from 'express'
import type { PoolClient } from 'pg'
import { householdSchema, type HouseholdInput } from '../../shared/households.ts'
import { idSchema, versionSchema } from '../../shared/models.ts'
import { pool, transaction } from '../db.ts'
import { closeHouseholdLinks, lockedHousehold } from '../households.ts'
import { audit, HttpError } from '../http.ts'
import { activePatient } from './patients.ts'
import { calendarLock, scheduleLock, insertVisit, member } from './planning.ts'

export const householdRouter = Router({ mergeParams: true })
async function attach(db: PoolClient, clinicId: string, id: string, members: string[]) {
  await db.query(
    `INSERT INTO household_patients(clinic_id,household_id,patient_id,ordinal)
    SELECT $1,$2,patient_id,ordinal-1 FROM unnest($3::uuid[]) WITH ORDINALITY AS x(patient_id,ordinal)`,
    [clinicId, id, members],
  )
}
export async function addHousehold(db: PoolClient, clinicId: string, input: HouseholdInput) {
  const { patientIds, ...details } = input
  const {
    rows: [home],
  } = await db.query('INSERT INTO households(clinic_id,details) VALUES($1,$2) RETURNING id,version', [
    clinicId,
    details,
  ])
  await attach(db, clinicId, home.id, patientIds)
  return { ...home, ...input }
}
householdRouter.get('/households', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT h.id,h.version,h.details,array_agg(m.patient_id ORDER BY m.ordinal) AS "patientIds"
    FROM households h JOIN household_patients m ON m.clinic_id=h.clinic_id AND m.household_id=h.id
    WHERE h.clinic_id=$1 GROUP BY h.id ORDER BY h.updated_at DESC,h.id`,
    [req.ctx.clinicId],
  )
  res.json(rows.map(({ details, ...h }) => ({ ...details, ...h })))
})
householdRouter.post('/households', async (req, res) => {
  const input = householdSchema.parse(req.body)
  const { clinicId } = req.ctx
  const home = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    for (const id of input.patientIds) await activePatient(db, clinicId, id)
    const result = await addHousehold(db, clinicId, input)
    for (const id of input.patientIds) await audit(db, req.ctx, 'Dossier rattaché à un foyer', id)
    return result
  })
  res.status(201).json(home)
})
householdRouter.put('/households/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { patientIds, version, ...details } = householdSchema
    .extend({ version: versionSchema })
    .parse(req.body)
  const { clinicId } = req.ctx
  const changed = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const previous = await lockedHousehold(db, clinicId, { id, version })
    for (const p of patientIds) if (!previous.includes(p)) await activePatient(db, clinicId, p)
    const revoked = await closeHouseholdLinks(db, clinicId, id)
    await db.query(
      'UPDATE households SET details=$3,version=version+1,updated_at=now() WHERE clinic_id=$1 AND id=$2',
      [clinicId, id, details],
    )
    await db.query('DELETE FROM household_patients WHERE clinic_id=$1 AND household_id=$2', [
      clinicId,
      id,
    ])
    await attach(db, clinicId, id, patientIds)
    for (const p of new Set([...patientIds, ...previous])) {
      const event = !patientIds.includes(p)
        ? 'Dossier détaché du foyer'
        : previous.includes(p)
          ? 'Foyer modifié'
          : 'Dossier rattaché à un foyer'
      await audit(db, req.ctx, event + (revoked.rowCount ? ' · accès du foyer désactivés' : ''), p)
    }
    return { id, version: version + 1, patientIds, ...details }
  })
  res.json(changed)
})
householdRouter.delete('/households/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const version = versionSchema.parse(req.body.version)
  const { clinicId } = req.ctx
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const ids = await lockedHousehold(db, clinicId, { id, version })
    await closeHouseholdLinks(db, clinicId, id, true)
    await db.query('DELETE FROM households WHERE clinic_id=$1 AND id=$2', [clinicId, id])
    for (const p of ids) await audit(db, req.ctx, 'Foyer supprimé et accès du foyer désactivés', p)
  })
  res.json({ ok: true })
})

householdRouter.post('/households/:id/visits', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { slots, mode, version } = groupSchema.parse(req.body)
  const { clinicId } = req.ctx
  const visits = await transaction(async (db) => {
    const settings = await calendarLock(db, clinicId)
    await lockedHousehold(
      db,
      clinicId,
      { id, version },
      slots.map((s) => s.patientId!),
    )
    if (!stillFuture(slots[0]))
      throw new HttpError(409, 'L’heure de départ est passée. Choisissez un autre créneau.')
    if (slots.some((s) => s.chair > settings.chairs || !inOpeningHours(s, settings)))
      throw new HttpError(409, 'Cette plage ne correspond plus aux horaires et fauteuils du cabinet.')
    for (const practitioner of new Set(slots.map((s) => s.practitionerId)))
      await member(db, clinicId, practitioner, true)
    const result: Visit[] = []
    for (const slot of slots) {
      requireReason(settings, slot.kind)
      await activePatient(db, clinicId, slot.patientId!)
      result.push(await insertVisit(db, clinicId, slot))
      await audit(
        db,
        req.ctx,
        mode === 'parallel'
          ? 'Rendez-vous du foyer planifié en parallèle'
          : 'Rendez-vous du foyer planifié à la suite',
        slot.patientId,
      )
    }
    return result
  })
  res.status(201).json(visits)
})
