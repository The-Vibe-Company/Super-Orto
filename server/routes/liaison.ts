import { Router, type Request } from 'express'
import { z } from 'zod'
import type { PoolClient } from 'pg'
import { pool, transaction } from '../db.ts'
import { absent, audit, conflict, HttpError, requirePractitioner, type Context } from '../http.ts'
import {
  discussionSchema,
  remarkSchema,
  type DiscussionInput,
  type Discussion,
} from '../../shared/liaison.ts'
import { idSchema, versionSchema } from '../../shared/models.ts'
import { taskSchema } from '../../shared/planning.ts'
import { insertTask, member, scheduleLock } from './planning.ts'
import { activePatient } from './patients.ts'

export const liaisonRouter = Router({ mergeParams: true })
const fields = `d.id,d.patient_id AS "patientId",d.author_id AS "authorId",d.target_id AS "targetId",d.subject,d.clinical,d.urgent,d.pinned,
 d.task_id AS "taskId",d.sequence,d.version,d.updated_at AS "updatedAt",d.closed_at AS "closedAt"`
const visible = 'd.clinic_id=$1 AND ($2::boolean OR NOT d.clinical)'
const ids = (ctx: Context) => [ctx.clinicId, ctx.role !== 'assistant', ctx.user.id]
const seen =
  'LEFT JOIN acknowledgements a ON a.clinic_id=d.clinic_id AND a.discussion_id=d.id AND a.user_id=$3'

async function find(db: PoolClient, req: Request, id: string) {
  const { clinicId } = req.ctx
  await scheduleLock(db, clinicId)
  const {
    rows: [row],
  } = await db.query<Discussion>(
    'SELECT ' + fields + ' FROM discussions d WHERE ' + visible + ' AND d.id=$3 FOR UPDATE',
    [clinicId, req.ctx.role !== 'assistant', id],
  )
  if (!row) throw absent()
  await member(db, clinicId, req.actor.id, row.clinical)
  return row
}
async function acknowledge(db: PoolClient, ctx: Context, id: string, ordinal: number) {
  return db.query(
    `INSERT INTO acknowledgements(clinic_id,discussion_id,user_id,latest) VALUES($1,$2,$3,$4)
 ON CONFLICT(discussion_id,user_id) DO UPDATE SET latest=excluded.latest,seen_at=now() WHERE acknowledgements.latest<excluded.latest`,
    [ctx.clinicId, id, ctx.user.id, ordinal],
  )
}
async function say(db: PoolClient, ctx: Context, id: string, body: string, ordinal: number) {
  await db.query(
    'INSERT INTO remarks(clinic_id,discussion_id,ordinal,author_id,body) VALUES($1,$2,$3,$4,$5)',
    [ctx.clinicId, id, ordinal, ctx.user.id, body],
  )
  await acknowledge(db, ctx, id, ordinal)
}
export async function insertDiscussion(
  db: PoolClient,
  ctx: Context,
  v: DiscussionInput,
  pinned = false,
) {
  const { clinicId } = ctx
  if (v.patientId) await activePatient(db, clinicId, v.patientId)
  await member(db, clinicId, v.targetId, v.clinical)
  const {
    rows: [saved],
  } = await db.query(
    `INSERT INTO discussions(clinic_id,author_id,target_id,patient_id,subject,urgent,clinical,pinned)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [clinicId, ctx.user.id, v.targetId, v.patientId, v.subject, v.urgent, v.clinical, pinned],
  )
  await say(db, ctx, saved.id, v.body, 1)
  return saved as { id: string }
}

liaisonRouter.get('/discussions/count', async (req, res) => {
  const {
    rows: [summary],
  } = await pool.query(
    `SELECT count(*)::int AS unread,(count(*) FILTER(WHERE d.urgent))::int AS urgent
   FROM discussions d ${seen} WHERE ${visible} AND d.closed_at IS NULL AND d.sequence>coalesce(a.latest,0)`,
    ids(req.ctx),
  )
  res.json(summary)
})
liaisonRouter.get('/discussions', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT ${fields},coalesce(a.latest,0) AS latest,left(m.body,170) AS preview
   FROM discussions d ${seen} JOIN remarks m ON m.clinic_id=d.clinic_id AND m.discussion_id=d.id AND m.ordinal=d.sequence
   WHERE ${visible} ORDER BY d.pinned DESC,d.updated_at DESC,d.id`,
    ids(req.ctx),
  )
  res.json(rows)
})
liaisonRouter.get('/discussions/:id', async (req, res) => {
  const values = [req.ctx.clinicId, req.ctx.role !== 'assistant', idSchema.parse(req.params.id)]
  const [messages, read] = await Promise.all([
    pool.query(
      `SELECT m.ordinal,m.body,m.author_id AS "authorId",m.created_at AS "createdAt"
    FROM discussions d JOIN remarks m ON m.clinic_id=d.clinic_id AND m.discussion_id=d.id WHERE ${visible} AND d.id=$3 ORDER BY m.ordinal`,
      values,
    ),
    pool.query(
      `SELECT a.user_id AS "userId",a.latest,a.seen_at AS "seenAt"
    FROM discussions d JOIN acknowledgements a ON a.clinic_id=d.clinic_id AND a.discussion_id=d.id
    WHERE ${visible} AND d.id=$3 ORDER BY a.seen_at DESC`,
      values,
    ),
  ])
  if (!messages.rowCount) throw absent()
  res.json({ messages: messages.rows, seen: read.rows })
})
liaisonRouter.post('/discussions', async (req, res) => {
  const data = discussionSchema.parse(req.body)
  if (data.clinical) requirePractitioner(req)
  const result = await transaction(async (db) => {
    await scheduleLock(db, req.ctx.clinicId)
    await member(db, req.ctx.clinicId, req.actor.id, data.clinical)
    const saved = await insertDiscussion(db, req.ctx, data)
    await audit(db, req.ctx, 'Sujet ouvert dans le cahier de liaison', data.patientId)
    return saved
  })
  res.status(201).json(result)
})
liaisonRouter.post('/discussions/:id/replies', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { body } = z.object({ body: remarkSchema }).strict().parse(req.body)
  await transaction(async (db) => {
    const d = await find(db, req, id)
    if (d.closedAt) throw new HttpError(409, 'Rouvrez ce sujet avant de répondre.')
    if (d.patientId) await activePatient(db, req.ctx.clinicId, d.patientId)
    await say(db, req.ctx, id, body, d.sequence + 1)
    await db.query(
      'UPDATE discussions SET sequence=sequence+1,version=version+1,updated_at=now() WHERE clinic_id=$1 AND id=$2',
      [req.ctx.clinicId, id],
    )
    await audit(db, req.ctx, 'Réponse dans le cahier de liaison', d.patientId)
  })
  res.status(204).end()
})
liaisonRouter.post('/discussions/:id/read', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { through } = z.object({ through: versionSchema }).parse(req.body)
  await transaction(async (db) => {
    const d = await find(db, req, id)
    if (through > d.sequence) throw conflict()
    const changed = await acknowledge(db, req.ctx, id, through)
    if (changed.rowCount) await db.query("SELECT pg_notify('super_orto_updates',$1)", [req.ctx.clinicId])
  })
  res.status(204).end()
})
liaisonRouter.patch('/discussions/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { action, version } = z
    .object({ action: z.enum(['close', 'reopen', 'pin', 'unpin']), version: versionSchema })
    .strict()
    .parse(req.body)
  const { clinicId } = req.ctx
  await transaction(async (db) => {
    const d = await find(db, req, id)
    if (d.version !== version) throw conflict()
    const closing = action === 'close'
    const pinning = action === 'pin' || action === 'unpin'
    if ((pinning && d.closedAt) || (!pinning && !!d.closedAt === closing)) throw conflict()
    if (pinning)
      await db.query('UPDATE discussions SET pinned=$3,version=version+1 WHERE clinic_id=$1 AND id=$2', [
        clinicId,
        id,
        action === 'pin',
      ])
    else
      await db.query(
        'UPDATE discussions SET pinned=false,closed_at=CASE WHEN $3 THEN now() END,version=version+1 WHERE clinic_id=$1 AND id=$2',
        [clinicId, id, closing],
      )
    const label = {
      pin: 'Sujet épinglé',
      unpin: 'Sujet désépinglé',
      close: 'Sujet résolu',
      reopen: 'Sujet rouvert',
    }
    await audit(db, req.ctx, 'Cahier de liaison · ' + label[action], d.patientId)
  })
  res.status(204).end()
})
liaisonRouter.post('/discussions/:id/task', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { dueOn, version } = z
    .object({ dueOn: taskSchema.shape.dueOn, version: versionSchema })
    .strict()
    .parse(req.body)
  const { clinicId } = req.ctx
  const result = await transaction(async (db) => {
    const d = await find(db, req, id)
    if (d.taskId || d.closedAt || d.clinical || version !== d.version) throw conflict()
    if (d.patientId) await activePatient(db, clinicId, d.patientId)
    await member(db, clinicId, d.targetId)
    const task = await insertTask(
      db,
      clinicId,
      taskSchema.parse({
        dueOn,
        patientId: d.patientId,
        assigneeId: d.targetId,
        urgent: d.urgent,
        title: d.subject,
      }),
    )
    await db.query('UPDATE discussions SET task_id=$3,version=version+1 WHERE clinic_id=$1 AND id=$2', [
      clinicId,
      id,
      task.id,
    ])
    await audit(db, req.ctx, 'Tâche créée depuis le cahier de liaison', d.patientId)
    return { id: task.id }
  })
  res.status(201).json(result)
})
