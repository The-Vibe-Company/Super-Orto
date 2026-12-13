import { Router } from 'express'
import { pool, transaction } from '../db.ts'
import { absent, audit, conflict, HttpError, requireOwner } from '../http.ts'
import { scheduleLock } from './planning.ts'
import { idSchema } from '../../shared/models.ts'
import {
  checkDeposit,
  depositLabels,
  depositNumber,
  depositSchema,
  type Deposit,
} from '../../shared/deposits.ts'

export const depositRouter = Router({ mergeParams: true })
const fields = `d.id,d.number,to_char(d.day,'YYYY-MM-DD') AS day,d.method,d.reference,d.expected::float8 AS expected,
  d.version,d.status,to_char(d.posted_on,'YYYY-MM-DD') AS "postedOn",d.amount::float8 AS amount,d.note,
  d.cancellation,d.created_at AS "createdAt",(SELECT name FROM "user" WHERE id=d.author_id) AS author,
  ARRAY(SELECT receipt_id FROM deposit_items WHERE clinic_id=d.clinic_id AND deposit_id=d.id ORDER BY receipt_id) AS receipts`
depositRouter.get('/deposits', async (req, res) => {
  requireOwner(req)
  const { rows } = await pool.query(
    'SELECT ' + fields + ' FROM deposits d WHERE d.clinic_id=$1 ORDER BY d.number DESC',
    [req.ctx.clinicId],
  )
  res.json(rows)
})
depositRouter.post('/deposits', async (req, res) => {
  requireOwner(req)
  const { clinicId } = req.ctx
  const input = depositSchema.parse(req.body)
  const deposit = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const {
      rows: [data],
    } = await db.query(
      `WITH candidates AS (
    SELECT r.id,r.amount,r.bundle_id FROM receipts r
    WHERE r.clinic_id=$1 AND r.id=ANY($2::uuid[]) AND r.method=$3 AND r.paid_on<=$4
    AND r.reversal_of IS NULL AND NOT EXISTS(SELECT 1 FROM receipts x WHERE x.clinic_id=$1 AND x.reversal_of=r.id)
    AND NOT EXISTS(SELECT 1 FROM deposit_items i WHERE i.clinic_id=$1 AND i.receipt_id=r.id AND NOT i.released)
  )
  SELECT count(*)::int AS count,sum(amount)::float8 AS total, EXISTS(
   SELECT 1 FROM receipts g WHERE g.clinic_id=$1 AND g.bundle_id IN (SELECT bundle_id FROM candidates)
    AND NOT (g.id=ANY($2::uuid[]))
    AND NOT EXISTS(SELECT 1 FROM receipts x WHERE x.clinic_id=$1 AND x.reversal_of=g.id)
  ) AS incomplete FROM candidates`,
      [clinicId, input.receipts, input.method, input.day],
    )
    if (data.count !== input.receipts.length || data.total !== input.expected)
      throw new HttpError(
        409,
        'Vérifiez les dates et les montants. Au moins une écriture est indisponible ou déjà remise.',
      )
    if (data.incomplete)
      throw new HttpError(409, 'Sélectionnez toutes les écritures disponibles du règlement groupé.')
    const {
      rows: [record],
    } = await db.query(
      `WITH serial AS (UPDATE clinics SET next_deposit=next_deposit+1 WHERE id=$1 RETURNING next_deposit-1 AS n)
   INSERT INTO deposits(clinic_id,number,day,method,reference,expected,author_id)
   SELECT $1,n,$2,$3,$4,$5,$6 FROM serial RETURNING id,number`,
      [clinicId, input.day, input.method, input.reference, input.expected, req.actor.id],
    )
    await db.query(
      'INSERT INTO deposit_items(clinic_id,deposit_id,receipt_id) SELECT $1,$2,unnest($3::uuid[])',
      [clinicId, record.id, input.receipts],
    )
    await audit(db, req.ctx, 'Remise ' + depositNumber(record.number) + ' préparée')
    const {
      rows: [result],
    } = await db.query('SELECT ' + fields + ' FROM deposits d WHERE d.clinic_id=$1 AND d.id=$2', [
      clinicId,
      record.id,
    ])
    return result
  })
  res.status(201).json(deposit)
})
depositRouter.patch('/deposits/:id', async (req, res) => {
  requireOwner(req)
  const { clinicId } = req.ctx
  const id = idSchema.parse(req.params.id)
  const action = checkDeposit.parse(req.body)
  const updated = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const {
      rows: [d],
    } = await db.query<Deposit>(
      'SELECT ' + fields + ' FROM deposits d WHERE d.clinic_id=$1 AND d.id=$2 FOR UPDATE',
      [clinicId, id],
    )
    if (!d) throw absent()
    if (d.version !== action.version || d.status === 'cancelled') throw conflict()
    if (action.action === 'match') {
      if (d.status === 'matched') throw conflict()
      if (action.postedOn < d.day) throw new HttpError(422, 'La date de valeur précède la remise.')
      d.status = action.amount === d.expected ? 'matched' : 'disputed'
      d.amount = action.amount
      d.postedOn = action.postedOn
      d.note = action.note
    } else if (action.action === 'reopen') {
      if (d.status === 'pending') throw conflict()
      d.status = 'pending'
      d.amount = null
      d.postedOn = null
      d.note = ''
    } else {
      d.status = 'cancelled'
      d.cancellation = action.reason
      await db.query('UPDATE deposit_items SET released=true WHERE clinic_id=$1 AND deposit_id=$2', [
        clinicId,
        id,
      ])
    }
    await db.query(
      'UPDATE deposits SET status=$3,posted_on=$4,amount=$5,note=$6,cancellation=$7,version=version+1 WHERE clinic_id=$1 AND id=$2',
      [clinicId, id, d.status, d.postedOn, d.amount, d.note, d.cancellation],
    )
    await audit(
      db,
      req.ctx,
      'Remise ' +
        depositNumber(d.number) +
        ' · ' +
        (action.action === 'reopen' ? 'Rapprochement rouvert' : depositLabels[d.status]),
    )
    return { ...d, version: d.version + 1 }
  })
  res.json(updated)
})
