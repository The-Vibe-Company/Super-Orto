import { requireReason } from '../reasons.ts'
import { withStaff } from '../hours.ts'
import { Router } from 'express'
import { z } from 'zod'
import type { PoolClient } from 'pg'
import { pool, transaction } from '../db.ts'
import { audit, conflict, HttpError } from '../http.ts'
import { activePatient } from './patients.ts'
import {
  assertFree,
  finishWaiting,
  insertVisit,
  member,
  calendarLock,
  scheduleLock,
} from './planning.ts'
import { familyLog, grant, type Grant } from './familyGrant.ts'
import { familyKey, stillFuture } from '../../shared/family.ts'
import { clinicSettingsSchema, idSchema, type Settings } from '../../shared/models.ts'
import { fitsPreference, offerSchema, type PublicOffer, type VisitOffer } from '../../shared/offers.ts'
import { inOpeningHours, isFree, type Slot, type Visit } from '../../shared/planning.ts'
export const offersRouter = Router({ mergeParams: true })
export const bookingRouter = Router()
const fields = `o.id,o.patient_id AS "patientId",o.link_id AS "linkId",o.choices,o.task_id AS "taskId",o.task_version AS "taskVersion",
  o.created_at AS "createdAt",o.expires_at AS "expiresAt",o.booked_visit AS "bookedVisit",
  CASE WHEN o.status='open' AND o.expires_at<=clock_timestamp() THEN 'expired' ELSE o.status END AS status`
const gone = () =>
  new HttpError(
    409,
    'Cette proposition n’est plus disponible. Actualisez votre espace ou contactez le cabinet.',
  )
function possible(slot: Slot, s: Settings) {
  return slot.chair <= s.chairs && stillFuture(slot) && inOpeningHours(slot, s)
}
export async function publicChoices(db: PoolClient, l: Grant): Promise<PublicOffer[]> {
  const { rows } = await db.query<VisitOffer & { ref: string }>(
    `SELECT ${fields}, m.ref FROM visit_offers o
   JOIN family_members m ON m.clinic_id=o.clinic_id AND m.link_id=o.link_id AND m.patient_id=o.patient_id
   JOIN patients p ON p.clinic_id=m.clinic_id AND p.id=m.patient_id AND p.archived_at IS NULL
   WHERE o.clinic_id=$1 AND o.link_id=$2 AND o.status='open' AND o.expires_at>now() ORDER BY o.created_at DESC`,
    [l.clinicId, l.id],
  )
  if (!rows.length) return []
  const days = Array.from(new Set(rows.flatMap((r) => r.choices.map((c) => c.day))))
  const visits = await db.query<Visit>(
    `SELECT to_char(day,'YYYY-MM-DD') AS day,minute,length,passages,chair,practitioner_id AS "practitionerId",patient_id AS "patientId",status
   FROM visits WHERE clinic_id=$1 AND day=ANY($2::date[]) AND status NOT IN ('cancelled','missed')`,
    [l.clinicId, days],
  )
  const users = await db.query(
    "SELECT user_id FROM clinic_members WHERE clinic_id=$1 AND role<>'assistant'",
    [l.clinicId],
  )
  const members = new Set(users.rows.map((r) => r.user_id))
  const s = await withStaff(db, l.clinicId, clinicSettingsSchema.parse(l.settings))
  return rows.map(({ id, ref, expiresAt, choices }) => ({
    id,
    ref,
    expiresAt,
    choices: choices.flatMap((c, index) =>
      possible(c, s) &&
      (!c.practitionerId || members.has(c.practitionerId)) &&
      visits.rows.every((v) => isFree(c, v))
        ? [{ index, day: c.day, minute: c.minute, length: c.length }]
        : [],
    ),
  }))
}
offersRouter.get('/offers', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT ${fields} FROM visit_offers o WHERE o.clinic_id=$1 ORDER BY o.created_at DESC`,
    [req.ctx.clinicId],
  )
  res.json(rows)
})
offersRouter.post('/offers', async (req, res) => {
  const data = offerSchema.parse(req.body)
  const { clinicId } = req.ctx
  const { patientId, task, choices, linkId, hours } = data
  const result = await transaction(async (db) => {
    const s = await calendarLock(db, clinicId)
    await activePatient(db, clinicId, patientId)
    const {
      rows: [link],
    } = await db.query(
      `SELECT l.expires_at FROM family_links l JOIN family_members m ON m.clinic_id=l.clinic_id AND m.link_id=l.id
     WHERE l.clinic_id=$1 AND l.id=$2 AND m.patient_id=$3 AND l.revoked_at IS NULL AND l.expires_at>clock_timestamp()`,
      [clinicId, linkId, patientId],
    )
    if (!link) throw new HttpError(409, 'Créez un lien actif pour cet espace famille.')
    let originalKind: string | undefined
    if (task) {
      const {
        rows: [current],
      } = await db.query(
        `SELECT availability FROM tasks WHERE clinic_id=$1 AND patient_id=$2 AND id=$3 AND version=$4 AND done_at IS NULL
       AND category='Liste d’attente' FOR UPDATE`,
        [clinicId, patientId, task.id, task.version],
      )
      if (!current) throw conflict()
      originalKind = current.availability?.kind
      if (current.availability && !choices.every((c) => fitsPreference(c, current.availability)))
        throw new HttpError(422, 'Certains créneaux ne correspondent pas aux disponibilités indiquées.')
    }
    requireReason(s, choices[0].kind, originalKind)
    for (const c of choices) {
      if (!possible(c, s))
        throw new HttpError(422, 'Choisissez des horaires à venir pendant les heures d’ouverture.')
      await member(db, clinicId, c.practitionerId, true)
      await assertFree(db, clinicId, c)
    }
    const existing = await db.query(
      "SELECT id FROM visit_offers WHERE clinic_id=$1 AND patient_id=$2 AND status='open' AND expires_at>now()",
      [clinicId, patientId],
    )
    if (existing.rowCount)
      throw new HttpError(
        409,
        'Une proposition est déjà en cours pour ce patient. Retirez-la avant de la remplacer.',
      )
    const {
      rows: [result],
    } = await db.query(
      `INSERT INTO visit_offers(clinic_id,link_id,patient_id,task_id,task_version,choices,expires_at,created_by)
     VALUES($1,$2,$3,$4,$5,$6,LEAST($7::timestamptz,now()+$8*interval '1 hour'),$9) RETURNING id`,
      [
        clinicId,
        linkId,
        patientId,
        task?.id,
        task?.version,
        JSON.stringify(choices),
        link.expires_at,
        hours,
        req.actor.id,
      ],
    )
    await audit(db, req.ctx, 'Créneaux proposés à la famille', patientId)
    return result
  })
  res.status(201).json(result)
})
offersRouter.delete('/offers/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { clinicId } = req.ctx
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const {
      rows: [result],
    } = await db.query(
      "UPDATE visit_offers SET status='revoked' WHERE id=$1 AND clinic_id=$2 AND status='open' RETURNING patient_id",
      [id, clinicId],
    )
    if (!result) throw conflict()
    await audit(db, req.ctx, 'Proposition de créneaux retirée', result.patient_id)
  })
  res.json({ ok: true })
})
bookingRouter.post('/choose', async (req, res) => {
  const { key, id, index } = z
    .object({ key: familyKey, id: idSchema, index: z.number().int().min(0).max(2).nullable() })
    .strict()
    .parse(req.body)
  await transaction(async (db) => {
    const l = await grant(db, key)
    const { clinicId } = l
    const {
      rows: [preview],
    } = await db.query<VisitOffer>(
      `SELECT ${fields} FROM visit_offers o WHERE o.clinic_id=$1 AND o.link_id=$2 AND o.id=$3`,
      [clinicId, l.id, id],
    )
    if (!preview || preview.status !== 'open') throw gone()
    const { patientId, taskId, taskVersion } = preview
    await activePatient(db, clinicId, patientId)
    // Follow the same lock order as a professional booking: clinic, patient, task, offer.
    if (taskId) {
      const task = await db.query(
        'SELECT id FROM tasks WHERE clinic_id=$1 AND id=$2 AND version=$3 AND done_at IS NULL FOR UPDATE',
        [clinicId, taskId, taskVersion],
      )
      if (!task.rowCount) throw gone()
    }
    const {
      rows: [current],
    } = await db.query<VisitOffer>(
      `SELECT ${fields} FROM visit_offers o WHERE o.clinic_id=$1 AND o.link_id=$2 AND o.id=$3 FOR UPDATE`,
      [clinicId, l.id, id],
    )
    if (!current || current.status !== 'open') throw gone()
    if (index === null) {
      await db.query("UPDATE visit_offers SET status='declined' WHERE clinic_id=$1 AND id=$2", [
        clinicId,
        id,
      ])
      await familyLog(db, clinicId, patientId, 'proposition de créneaux déclinée')
      return
    }
    const slot = current.choices[index]
    if (
      !slot ||
      slot.patientId !== patientId ||
      !possible(slot, await withStaff(db, clinicId, clinicSettingsSchema.parse(l.settings)))
    )
      throw gone()
    try {
      await member(db, clinicId, slot.practitionerId, true)
      const booked = await insertVisit(db, clinicId, slot, 'confirmed')
      await db.query(
        "UPDATE visit_offers SET status='booked',booked_visit=$3 WHERE clinic_id=$1 AND id=$2",
        [clinicId, id, booked.id],
      )
      if (taskId && taskVersion)
        await finishWaiting(db, clinicId, patientId, { id: taskId, version: taskVersion })
    } catch (error) {
      if (error instanceof HttpError) throw gone()
      throw error
    }
    await familyLog(db, clinicId, patientId, 'créneau choisi et rendez-vous confirmé')
  })
  res.json({ ok: true })
})
