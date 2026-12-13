import { requireReason, keepReason } from '../reasons.ts'
import { withStaff, requirePresence } from '../hours.ts'
import { callSeconds, callActive } from '../../shared/reception.ts'
import { taskRefSchema, type TaskRef } from '../../shared/offers.ts'
import { Router } from 'express'
import { z } from 'zod'
import type { PoolClient } from 'pg'
import { clinicSettingsSchema, idSchema, versionSchema } from '../../shared/models.ts'
import {
  isFree,
  states,
  statusSchema,
  taskSchema,
  visitSchema,
  type Slot,
  type Visit,
  type VisitStatus,
  type TaskInput,
} from '../../shared/planning.ts'
import { at, today } from '../../shared/dates.ts'
import { pool, transaction } from '../db.ts'
import { absent, audit, conflict, HttpError } from '../http.ts'
import { activePatient } from './patients.ts'

export const planningRouter = Router({ mergeParams: true })
const fields = `id,patient_id AS "patientId",practitioner_id AS "practitionerId",to_char(day,'YYYY-MM-DD') AS day,
 ticket,called_at AS "calledAt",family_arrival AS "familyArrival",closure_id AS "closureId",minute,length,passages,chair,kind,remark,status,version,arrived_at AS "arrivedAt",started_at AS "startedAt",ended_at AS "endedAt"`
const taskFields = `id,patient_id AS "patientId",assignee_id AS "assigneeId",title,category,detail,urgent,availability,
to_char(due_on,'YYYY-MM-DD') AS "dueOn",done_at AS "doneAt",version,started_at AS "startedAt",
series_id AS "seriesId",series_position AS "seriesPosition",series_length AS "seriesLength",cadence`
export async function scheduleLock(db: PoolClient, clinicId: string) {
  const { rows } = await db.query('SELECT settings FROM clinics WHERE id=$1 FOR UPDATE', [clinicId])
  if (!rows[0]) throw absent()
  return clinicSettingsSchema.parse(rows[0].settings)
}
export async function calendarLock(db: PoolClient, clinicId: string) {
  const settings = await scheduleLock(db, clinicId)
  return withStaff(db, clinicId, settings)
}
export async function member(
  db: PoolClient,
  clinicId: string,
  user: string | null,
  practitioner = false,
) {
  if (!user) return
  const { rows } = await db.query('SELECT role FROM clinic_members WHERE user_id=$1 AND clinic_id=$2', [
    user,
    clinicId,
  ])
  if (!rows[0] || (practitioner && rows[0].role === 'assistant'))
    throw new HttpError(422, 'Ce membre n’est pas disponible pour cette action.')
}
// The clinic row is locked until commit. Two requests cannot both claim a free interval.
export async function assertFree(db: PoolClient, clinicId: string, v: Slot, id: string | null = null) {
  // All writers hold the clinic's schedule lock. Several overlapping chair
  // reservations can now refer to one practitioner, so check every candidate.
  const { rows } = await db.query<Visit>(
    `SELECT ${fields} FROM visits WHERE clinic_id=$1 AND day=$2
    AND minute < $3 AND minute+length > $4 AND status NOT IN ('cancelled','missed')
    AND (chair=$5 OR patient_id=$6 OR practitioner_id=$7) AND id IS DISTINCT FROM $8
    ORDER BY (patient_id=$6) DESC NULLS LAST,(chair=$5) DESC,minute,chair`,
    [clinicId, v.day, v.minute + v.length, v.minute, v.chair, v.patientId, v.practitionerId, id],
  )
  const other = rows.find((row) => !isFree(v, row))
  if (other) {
    const reason =
      v.patientId && other.patientId === v.patientId
        ? 'Ce patient a déjà un rendez-vous'
        : other.chair === v.chair
          ? 'Ce fauteuil est déjà réservé'
          : 'Ce praticien est déjà réservé'
    throw new HttpError(409, reason + ' sur ce créneau le ' + at(v.day).toFormat('dd/LL/yyyy') + '.')
  }
}
function slotValues(clinicId: string, s: Slot) {
  return [
    clinicId,
    s.patientId,
    s.practitionerId,
    s.day,
    s.minute,
    s.length,
    s.chair,
    s.kind,
    s.remark,
    s.passages ? JSON.stringify(s.passages) : null,
  ]
}
export async function finishWaiting(
  db: PoolClient,
  clinicId: string,
  patientId: string | null,
  task: TaskRef,
) {
  const closed = await db.query(
    "UPDATE tasks SET done_at=now(),version=version+1 WHERE clinic_id=$1 AND id=$2 AND version=$3 AND patient_id=$4 AND done_at IS NULL AND category IN ('Liste d’attente','Rappel')",
    [clinicId, task.id, task.version, patientId],
  )
  if (!closed.rowCount) throw conflict()
}
export async function insertVisit(
  db: PoolClient,
  clinicId: string,
  v: Slot,
  status: VisitStatus = 'scheduled',
) {
  await assertFree(db, clinicId, v)
  const { rows } = await db.query(
    `INSERT INTO visits(clinic_id,patient_id,practitioner_id,day,minute,length,chair,kind,remark,passages,status,arrived_at,started_at,ended_at)
  VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,
    CASE WHEN $11 IN ('waiting','seated','done') THEN now()-interval '8 minutes' END,
    CASE WHEN $11 IN ('seated','done') THEN now()-interval '4 minutes' END,
    CASE WHEN $11='done' THEN now() END)
  RETURNING ${fields}`,
    [...slotValues(clinicId, v), status],
  )
  return rows[0] as Visit
}
planningRouter.get('/visits', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT ${fields} FROM visits WHERE clinic_id=$1 ORDER BY day,minute,chair`,
    [req.ctx.clinicId],
  )
  res.json(rows)
})
planningRouter.post('/visits', async (req, res) => {
  const { slot, count, interval, task } = z
    .object({
      slot: visitSchema,
      task: taskRefSchema.optional(),
      count: z.number().int().min(1).max(12).default(1),
      interval: z.number().int().min(1).max(52).default(1),
    })
    .parse(req.body)
  const { clinicId } = req.ctx
  const visits = await transaction(async (db) => {
    const settings = await calendarLock(db, clinicId)
    await keepReason(
      db,
      clinicId,
      settings,
      slot.kind,
      task && count === 1 ? { task: task.id } : undefined,
    )
    if (slot.chair > settings.chairs) throw new HttpError(422, 'Fauteuil indisponible.')
    if (slot.patientId) await activePatient(db, clinicId, slot.patientId)
    await member(db, clinicId, slot.practitionerId, true)
    const result: Visit[] = []
    for (let i = 0; i < count; i++) {
      const day = at(slot.day)
        .plus({ weeks: i * interval })
        .toISODate()!
      const visit = visitSchema.parse({ ...slot, day })
      requirePresence(settings, visit)
      result.push(await insertVisit(db, clinicId, visit))
    }
    if (task) {
      await finishWaiting(db, clinicId, slot.patientId, task)
      await audit(db, req.ctx, 'Tâche terminée avec le rendez-vous', slot.patientId)
    }
    await audit(
      db,
      req.ctx,
      count > 1
        ? 'Série de ' + count + ' rendez-vous créée'
        : slot.patientId
          ? 'Rendez-vous planifié'
          : 'Plage bloquée',
      slot.patientId,
    )
    return result
  })
  res.status(201).json(visits)
})
planningRouter.put('/visits/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { slot, version, requestId } = z
    .object({ slot: visitSchema, version: versionSchema, requestId: idSchema.optional() })
    .parse(req.body)
  const { clinicId } = req.ctx
  const updated = await transaction(async (db) => {
    const settings = await calendarLock(db, clinicId)
    await keepReason(db, clinicId, settings, slot.kind, { visit: id })
    if (slot.chair > settings.chairs) throw new HttpError(422, 'Fauteuil indisponible.')
    if (slot.patientId) await activePatient(db, clinicId, slot.patientId)
    await member(db, clinicId, slot.practitionerId, true)
    if (requestId) {
      const result = await db.query(
        "SELECT id,minute,to_char(day,'YYYY-MM-DD') AS day FROM family_requests WHERE clinic_id=$1 AND id=$2 AND visit_id=$3 AND patient_id=$4 AND state='pending' AND kind='move' FOR UPDATE",
        [clinicId, requestId, id, slot.patientId],
      )
      if (!result.rowCount) throw conflict()
      if (result.rows[0].minute === slot.minute && result.rows[0].day === slot.day)
        throw new HttpError(422, 'Choisissez un nouveau jour ou un nouvel horaire.')
    }
    requirePresence(settings, slot)
    await assertFree(db, clinicId, slot, id)
    const { rows } = await db.query(
      `UPDATE visits SET closure_id=NULL,practitioner_id=$3,day=$4,minute=$5,length=$6,chair=$7,kind=$8,remark=$9,passages=$10,
        updated_at=now(),version=version+1,status='scheduled',arrived_at=NULL,started_at=NULL,ended_at=NULL
        WHERE clinic_id=$1 AND patient_id IS NOT DISTINCT FROM $2 AND id=$11 AND version=$12
        AND status IN ('scheduled','confirmed','cancelled','missed') RETURNING ${fields}`,
      [...slotValues(clinicId, slot), id, version],
    )
    if (!rows.length) throw conflict()
    if (requestId)
      await db.query('UPDATE family_requests SET answered_by=$3 WHERE clinic_id=$1 AND id=$2', [
        clinicId,
        requestId,
        req.actor.id,
      ])
    await audit(db, req.ctx, slot.patientId ? 'Rendez-vous modifié' : 'Plage modifiée', slot.patientId)
    return rows[0]
  })
  res.json(updated)
})
export async function assertChairReady(db: PoolClient, clinicId: string, id: string) {
  const other = await db.query(
    `SELECT b.status FROM visits a JOIN visits b ON b.clinic_id=a.clinic_id AND b.day=a.day AND b.chair=a.chair AND b.id<>a.id
 WHERE a.clinic_id=$1 AND a.id=$2 AND (b.status='seated' OR (b.status='waiting' AND b.called_at>now()-$3*interval '1 second')) LIMIT 1`,
    [clinicId, id, callSeconds],
  )
  if (other.rowCount)
    throw new HttpError(
      409,
      other.rows[0].status === 'seated'
        ? 'Ce fauteuil est occupé. Terminez la séance en cours.'
        : 'Un autre numéro a été appelé pour ce fauteuil. Retirez cet appel pour continuer.',
    )
}
planningRouter.patch('/visits/:id/status', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { status, version } = z.object({ status: statusSchema, version: versionSchema }).parse(req.body)
  const { clinicId } = req.ctx
  const result = await transaction(async (db) => {
    const settings = await calendarLock(db, clinicId)
    const v = (
      await db.query<Visit>(`SELECT ${fields} FROM visits WHERE clinic_id=$1 AND id=$2 FOR UPDATE`, [
        clinicId,
        id,
      ])
    ).rows[0]
    if (!v) throw absent()
    if (v.version !== version) throw conflict()
    if (!v.patientId && status !== 'cancelled' && status !== 'scheduled')
      throw new HttpError(422, 'Statut indisponible pour une plage bloquée.')
    if (v.patientId) await activePatient(db, clinicId, v.patientId)
    if (!['missed', 'cancelled'].includes(status)) {
      if (['cancelled', 'missed', 'done'].includes(v.status) && status !== 'done')
        requirePresence(settings, v)
      await assertFree(db, clinicId, v, id)
    }
    if (['seated', 'waiting'].includes(status) && v.day !== today())
      throw new HttpError(422, 'Ce rendez-vous n’est pas prévu aujourd’hui.')
    if (status === 'seated') await assertChairReady(db, clinicId, id)
    const { rows } = await db.query(
      `UPDATE visits SET status=$3,version=version+1,updated_at=now(),
      arrived_at=CASE WHEN $3 IN ('seated','waiting') THEN COALESCE(arrived_at,now()) WHEN $3='done' THEN arrived_at END,
      started_at=CASE WHEN $3='seated' THEN COALESCE(started_at,now()) WHEN $3='done' THEN started_at END,
      ended_at=CASE WHEN $3='done' THEN now() END WHERE clinic_id=$1 AND id=$2 RETURNING ${fields}`,
      [clinicId, id, status],
    )
    await audit(
      db,
      req.ctx,
      (v.patientId ? 'Rendez-vous · ' : 'Indisponibilité · ') + states[status],
      v.patientId,
    )
    return rows[0]
  })
  res.json(result)
})

export async function insertTask(db: PoolClient, clinicId: string, t: TaskInput) {
  if (t.availability) await member(db, clinicId, t.availability.practitionerId, true)
  const { rows } = await db.query(
    `INSERT INTO tasks(clinic_id,patient_id,assignee_id,title,category,due_on,urgent,detail,availability)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING ${taskFields}`,
    [
      clinicId,
      t.patientId,
      t.assigneeId,
      t.title,
      t.category,
      t.dueOn,
      t.urgent,
      t.detail,
      t.availability,
    ],
  )
  return rows[0]
}
planningRouter.get('/tasks', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT ${taskFields} FROM tasks WHERE clinic_id=$1 ORDER BY urgent DESC,due_on,created_at`,
    [req.ctx.clinicId],
  )
  res.json(rows)
})
planningRouter.post('/tasks', async (req, res) => {
  const t = taskSchema.parse(req.body)
  const { clinicId } = req.ctx
  const created = await transaction(async (db) => {
    if (t.availability) requireReason(await scheduleLock(db, clinicId), t.availability.kind)
    if (t.patientId) await activePatient(db, clinicId, t.patientId)
    await member(db, clinicId, t.assigneeId)
    const item = await insertTask(db, clinicId, t)
    await audit(db, req.ctx, 'Tâche ajoutée', t.patientId)
    return item
  })
  res.status(201).json(created)
})
planningRouter.put('/tasks/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { task: t, version } = z.object({ task: taskSchema, version: versionSchema }).parse(req.body)
  const { clinicId } = req.ctx
  const updated = await transaction(async (db) => {
    if (t.availability)
      await keepReason(db, clinicId, await scheduleLock(db, clinicId), t.availability.kind, { task: id })
    if (t.patientId) await activePatient(db, clinicId, t.patientId)
    await member(db, clinicId, t.assigneeId)
    if (t.availability) await member(db, clinicId, t.availability.practitionerId, true)
    const { rows } = await db.query(
      `UPDATE tasks SET patient_id=$3,assignee_id=$4,title=$5,category=$6,due_on=$7,urgent=$8,detail=$9,availability=$11,version=version+1
      WHERE clinic_id=$1 AND id=$2 AND version=$10
      AND (series_id IS NULL OR ($6<>'Liste d’attente' AND patient_id IS NOT DISTINCT FROM $3)) RETURNING ${taskFields}`,
      [
        clinicId,
        id,
        t.patientId,
        t.assigneeId,
        t.title,
        t.category,
        t.dueOn,
        t.urgent,
        t.detail,
        version,
        t.availability,
      ],
    )
    if (!rows.length) throw conflict()
    await audit(db, req.ctx, 'Tâche modifiée', t.patientId)
    return rows[0]
  })
  res.json(updated)
})
planningRouter.patch('/tasks/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { done, version } = z.object({ done: z.boolean(), version: versionSchema }).parse(req.body)
  const { clinicId } = req.ctx
  await transaction(async (db) => {
    const { rows } = await db.query(
      'UPDATE tasks SET done_at=CASE WHEN $3 THEN now() END,version=version+1 WHERE clinic_id=$1 AND id=$2 AND version=$4 RETURNING patient_id',
      [clinicId, id, done, version],
    )
    if (!rows.length) throw conflict()
    await audit(db, req.ctx, done ? 'Tâche terminée' : 'Tâche rouverte', rows[0].patient_id)
  })
  res.json({ ok: true })
})
planningRouter.delete('/tasks/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id),
    version = versionSchema.parse(req.body.version)
  await transaction(async (db) => {
    const { rows } = await db.query(
      'DELETE FROM tasks WHERE clinic_id=$1 AND id=$2 AND version=$3 RETURNING patient_id',
      [req.ctx.clinicId, id, version],
    )
    if (!rows[0]) throw conflict()
    await audit(db, req.ctx, 'Tâche supprimée', rows[0].patient_id)
  })
  res.json({ ok: true })
})

planningRouter.patch('/visits/:id/chair', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { chair, version } = z
    .object({ chair: z.number().int().min(1).max(6), version: versionSchema })
    .strict()
    .parse(req.body)
  const { clinicId } = req.ctx
  const result = await transaction(async (db) => {
    const settings = await scheduleLock(db, clinicId)
    const {
      rows: [current],
    } = await db.query<Visit>(
      'SELECT ' + fields + ' FROM visits WHERE clinic_id=$1 AND id=$2 FOR UPDATE',
      [clinicId, id],
    )
    if (!current) throw absent()
    if (
      current.version !== version ||
      current.day !== today() ||
      !current.patientId ||
      current.status !== 'waiting'
    )
      throw conflict()
    if (chair === current.chair || chair > settings.chairs)
      throw new HttpError(422, 'Choisissez un autre fauteuil du cabinet.')
    if (callActive(current.calledAt))
      throw new HttpError(409, 'Retirez l’appel avant de changer de fauteuil.')
    await activePatient(db, clinicId, current.patientId)
    await assertFree(db, clinicId, { ...current, chair }, id)
    const {
      rows: [next],
    } = await db.query(
      'UPDATE visits SET chair=$3,version=version+1,called_at=NULL,updated_at=now() WHERE clinic_id=$1 AND id=$2 RETURNING ' +
        fields,
      [clinicId, id, chair],
    )
    await assertChairReady(db, clinicId, id)
    await audit(
      db,
      req.ctx,
      'Réaffectation en salle d’attente · Fauteuil ' + current.chair + ' vers ' + chair,
      current.patientId,
    )
    return next
  })
  res.json(result)
})
