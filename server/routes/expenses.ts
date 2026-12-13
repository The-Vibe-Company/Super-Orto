import { randomUUID } from 'node:crypto'
import express, { Router } from 'express'
import type { PoolClient } from 'pg'
import { pool, transaction } from '../db.ts'
import { requireOwner, absent, audit, conflict, HttpError, type Context } from '../http.ts'
import { idSchema, versionSchema } from '../../shared/models.ts'
import {
  addExpenseSchema,
  expenseActionSchema,
  recurring,
  type AddExpense,
} from '../../shared/expenses.ts'
import { uploadSize, cabinetLimit } from '../../shared/media.ts'
import { inspectFile, quota, uploadLimit } from './media.ts'
import { scheduleLock } from './planning.ts'

export const expenseRouter = Router({ mergeParams: true })
expenseRouter.use('/expenses', (req, _res, next) => {
  requireOwner(req)
  next()
})
expenseRouter.get('/expenses', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT e.id,e.version,e.details,e.series,e.sequence,e.total,e.method,e.reason,
    to_char(e.due_on,'YYYY-MM-DD') AS "dueOn",to_char(e.paid_on,'YYYY-MM-DD') AS "paidOn",
    e.created_at AS "createdAt",e.voided_at AS "voidedAt",e.is_example AS "isExample",
    u.name AS author,coalesce(f.size,0) AS size,f.mime
    FROM expenses e LEFT JOIN "user" u ON u.id=e.author_id
    LEFT JOIN expense_files f ON e.clinic_id=f.clinic_id AND e.id=f.expense_id
    WHERE e.clinic_id=$1 ORDER BY e.due_on DESC,e.created_at DESC`,
    [req.ctx.clinicId],
  )
  res.json(rows.map(({ details, ...meta }) => ({ ...details, ...meta })))
})
export async function insertExpenses(db: PoolClient, ctx: Context, data: AddExpense, example = false) {
  const { count } = data
  const series = count > 1 ? randomUUID() : null
  const entries = recurring(data).map(({ dueOn, payment, ...details }, i) => ({
    due: dueOn,
    paid: payment?.paidOn ?? null,
    method: payment?.method ?? null,
    details,
    n: i + 1,
  }))
  const { rows } = await db.query(
    `INSERT INTO expenses(clinic_id,author_id,due_on,paid_on,method,details,series,sequence,total,is_example)
    SELECT $1,$2,x.due,x.paid,x.method,x.details,$3,x.n,$4,$5
    FROM jsonb_to_recordset($6::jsonb) AS x(due date,paid date,method text, details jsonb,n int)
    RETURNING id,sequence`,
    [ctx.clinicId, ctx.user.id, series, count, example, JSON.stringify(entries)],
  )
  return rows.find((r) => r.sequence === 1).id as string
}
expenseRouter.post('/expenses', async (req, res) => {
  const input = addExpenseSchema.parse(req.body)
  const id = await transaction(async (db) => {
    await scheduleLock(db, req.ctx.clinicId)
    const result = await insertExpenses(db, req.ctx, input)
    await audit(db, req.ctx, input.count > 1 ? 'Série de dépenses ajoutée' : 'Dépense ajoutée')
    return result
  })
  res.status(201).json({ id })
})
async function lock(db: PoolClient, ctx: Context, id: string, version: number) {
  await scheduleLock(db, ctx.clinicId)
  const {
    rows: [current],
  } = await db.query(
    'SELECT series,sequence,version,paid_on,voided_at FROM expenses WHERE clinic_id=$1 AND id=$2 FOR UPDATE',
    [ctx.clinicId, id],
  )
  if (!current) throw absent()
  if (version !== current.version || current.voided_at) throw conflict()
  return current
}
expenseRouter.patch('/expenses/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const input = expenseActionSchema.parse(req.body)
  const { clinicId } = req.ctx
  await transaction(async (db) => {
    const current = await lock(db, req.ctx, id, input.version)
    if (input.action === 'void') {
      const changed = await db.query(
        `UPDATE expenses SET voided_at=now(),reason=$3,version=version+1
        WHERE clinic_id=$1 AND voided_at IS NULL AND (id=$2 OR (series=$4 AND sequence>$5 AND paid_on IS NULL))`,
        [clinicId, id, input.reason, input.following ? current.series : null, current.sequence],
      )
      await audit(db, req.ctx, 'Dépenses annulées · ' + changed.rowCount)
    } else {
      if (current.paid_on) throw new HttpError(409, 'Cette dépense a déjà été payée.')
      if (input.action === 'pay') {
        await db.query(
          'UPDATE expenses SET paid_on=$3,method=$4,version=version+1 WHERE clinic_id=$1 AND id=$2',
          [clinicId, id, input.payment.paidOn, input.payment.method],
        )
        await audit(db, req.ctx, 'Règlement fournisseur enregistré')
      } else {
        const { dueOn, ...details } = input.expense
        await db.query(
          'UPDATE expenses SET due_on=$3,details=$4,version=version+1 WHERE clinic_id=$1 AND id=$2',
          [clinicId, id, dueOn, details],
        )
        await audit(db, req.ctx, 'Dépense modifiée')
      }
    }
  })
  res.json({ ok: true })
})
expenseRouter.post(
  '/expenses/:id/file',
  uploadLimit,
  express.raw({ type: 'application/octet-stream', limit: uploadSize, inflate: false }),
  async (req, res) => {
    const { clinicId } = req.ctx
    const id = idSchema.parse(req.params.id)
    const version = versionSchema.parse(Number(req.query.version))
    const file = await inspectFile(req.body)
    if (file.mime === 'model/stl') throw new HttpError(422, 'Choisissez une image ou un PDF.')
    await transaction(async (db) => {
      await lock(db, req.ctx, id, version)
      const { rows } = await db.query(quota, [clinicId])
      if (rows[0].usage + file.original.length > cabinetLimit(req.actor.demoUntil))
        throw new HttpError(409, 'L’espace de stockage du cabinet est insuffisant.')
      await db.query(
        'INSERT INTO expense_files(clinic_id,expense_id,size,mime,original) VALUES($1,$2,$3,$4,$5)',
        [clinicId, id, file.original.length, file.mime, file.original],
      )
      await db.query('UPDATE expenses SET version=version+1 WHERE clinic_id=$1 AND id=$2', [
        clinicId,
        id,
      ])
      await audit(db, req.ctx, 'Justificatif ajouté à une dépense')
    })
    res.status(201).json({ ok: true })
  },
)
expenseRouter.delete('/expenses/:id/file', async (req, res) => {
  const { clinicId } = req.ctx
  const id = idSchema.parse(req.params.id)
  const version = versionSchema.parse(req.body?.version)
  await transaction(async (db) => {
    await lock(db, req.ctx, id, version)
    const result = await db.query('DELETE FROM expense_files WHERE clinic_id=$1 AND expense_id=$2', [
      clinicId,
      id,
    ])
    if (!result.rowCount) throw absent()
    await db.query('UPDATE expenses SET version=version+1 WHERE clinic_id=$1 AND id=$2', [clinicId, id])
    await audit(db, req.ctx, 'Justificatif de dépense retiré')
  })
  res.json({ ok: true })
})
expenseRouter.get('/expenses/:id/file', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const {
    rows: [file],
  } = await pool.query('SELECT mime,original FROM expense_files WHERE clinic_id=$1 AND expense_id=$2', [
    req.ctx.clinicId,
    id,
  ])
  if (!file) throw absent()
  await transaction(async (db) => audit(db, req.ctx, 'Justificatif de dépense téléchargé'))
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox")
  res
    .attachment('justificatif-' + id.slice(0, 8) + '.' + file.mime.split('/')[1])
    .type(file.mime)
    .send(file.original)
})
