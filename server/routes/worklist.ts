import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { transaction } from '../db.ts'
import { audit, conflict, HttpError } from '../http.ts'
import { idSchema } from '../../shared/models.ts'
import { cycleSchema, occurrences, moveSchema, endSeriesSchema } from '../../shared/worklist.ts'
import { scheduleLock, member } from './planning.ts'
import { activePatient } from './patients.ts'

export const worklistRouter = Router({ mergeParams: true })

worklistRouter.post('/task-series', async (req, res) => {
  const { task: t, cadence, count } = cycleSchema.parse(req.body)
  const { clinicId } = req.ctx
  const series = randomUUID()
  const days = occurrences(t.dueOn, cadence, count)
  if (days.some((d) => !d || d > '2100-12-31' || d < '1900-01-01'))
    throw new HttpError(422, 'La série dépasse les dates prises en charge.')
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    if (t.patientId) await activePatient(db, clinicId, t.patientId)
    await member(db, clinicId, t.assigneeId)
    await db.query(
      `INSERT INTO tasks(clinic_id,patient_id,assignee_id,title,category,due_on,urgent,detail,series_id,series_position,series_length,cadence)
    SELECT $1,$2,$3,$4,$5,due_on,$7,$8,$9,i,$10,$11 FROM unnest($6::date[]) WITH ORDINALITY AS d(due_on,i)`,
      [
        clinicId,
        t.patientId,
        t.assigneeId,
        t.title,
        t.category,
        days,
        t.urgent,
        t.detail,
        series,
        count,
        cadence,
      ],
    )
    await audit(db, req.ctx, 'Série de tâches créée · ' + count, t.patientId)
  })
  res.status(201).json({ series })
})

worklistRouter.delete('/task-series', async (req, res) => {
  const { seriesId, position, remaining } = endSeriesSchema.parse(req.body)
  const { clinicId } = req.ctx
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const { rows } = await db.query(
      `SELECT id,version,patient_id FROM tasks
    WHERE clinic_id=$1 AND series_id=$2 AND series_position>=$3 AND done_at IS NULL
    ORDER BY series_position FOR UPDATE`,
      [clinicId, seriesId, position],
    )
    const expected = new Map(remaining.map((t) => [t.id, t.version]))
    if (
      expected.size !== remaining.length ||
      rows.length !== expected.size ||
      rows.some((t) => expected.get(t.id) !== t.version)
    )
      throw conflict()
    const result = await db.query(
      'DELETE FROM tasks WHERE clinic_id=$1 AND series_id=$2 AND id=ANY($3::uuid[]) AND done_at IS NULL',
      [clinicId, seriesId, [...expected.keys()]],
    )
    if (result.rowCount !== rows.length) throw conflict()
    await audit(
      db,
      req.ctx,
      'Série interrompue · ' + rows.length + ' tâche' + (rows.length === 1 ? ' retirée' : 's retirées'),
      rows[0].patient_id,
    )
  })
  res.json({ ok: true })
})

worklistRouter.patch('/tasks/:id/phase', async (req, res) => {
  const { clinicId } = req.ctx
  const id = idSchema.parse(req.params.id)
  const { phase, version, take, dueOn } = moveSchema.parse(req.body)
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const {
      rows: [current],
    } = await db.query(
      'SELECT category,assignee_id,patient_id,version FROM tasks WHERE clinic_id=$1 AND id=$2 FOR UPDATE',
      [clinicId, id],
    )
    if (!current || current.version !== version) throw conflict()
    if (current.category === 'Liste d’attente')
      throw new HttpError(422, 'Gérez les demandes de créneau dans la liste d’attente.')
    if (take && current.assignee_id && current.assignee_id !== req.actor.id) throw conflict()
    if (take) await member(db, clinicId, req.actor.id)
    await db.query(
      `UPDATE tasks SET version=version+1,done_at=CASE WHEN $3='done' THEN coalesce(done_at,now()) END,
    started_at=CASE WHEN $3='active' THEN coalesce(started_at,now()) WHEN $3='done' THEN started_at END,
    assignee_id=coalesce($4,assignee_id), due_on=coalesce($5,due_on)
    WHERE clinic_id=$1 AND id=$2`,
      [clinicId, id, phase, take ? req.actor.id : null, dueOn ?? null],
    )
    await audit(
      db,
      req.ctx,
      dueOn
        ? 'Échéance de tâche modifiée'
        : phase === 'done'
          ? 'Tâche terminée'
          : phase === 'active'
            ? 'Tâche en cours'
            : 'Tâche à faire',
      current.patient_id,
    )
  })
  res.json({ ok: true })
})
