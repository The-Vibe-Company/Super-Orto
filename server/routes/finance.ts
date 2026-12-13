import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import type { PoolClient } from 'pg'
import { pool, transaction } from '../db.ts'
import { audit, absent, conflict, HttpError, requirePractitioner, requireOwner } from '../http.ts'
import { idSchema, versionSchema } from '../../shared/models.ts'
import { today, formatDay } from '../../shared/dates.ts'
import {
  changeQuoteSchema,
  closureSchema,
  paymentSchema,
  groupPaymentSchema,
  bundleNumber,
  quoteNumber,
  quoteSchema,
  quoteTemplateSchema,
  quoteStates,
  quoteTransitions,
  reverseSchema,
  totalPrice,
  type Quote,
  type QuoteInput,
  type QuoteState,
  type Payment,
  type PaymentInput,
} from '../../shared/finance.ts'
import { activePatient } from './patients.ts'
import { scheduleLock } from './planning.ts'

export const financeRouter = Router({ mergeParams: true })
const fields = `id,number,patient_id AS "patientId",title,items,schedule,comment,status,version,
  to_char(issued_on,'YYYY-MM-DD') AS date,created_at AS "createdAt"`
const receiptFields = `r.id,r.number,r.quote_id AS "quoteId",r.patient_id AS "patientId",
  r.bundle_id AS "bundleId",r.amount,r.method,r.payer,r.memo,r.reversal_of AS "reversalOf",u.name AS author,
  to_char(r.paid_on,'YYYY-MM-DD') AS date,r.created_at AS "createdAt"`
const receiptFrom = ' FROM receipts r LEFT JOIN "user" u ON u.id=r.author_id '
financeRouter.get('/finance', async (req, res) => {
  const { clinicId } = req.ctx
  const pid = req.query.patient ? idSchema.parse(req.query.patient) : null
  const data = await transaction(async (db) => {
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
    const values = [clinicId, pid]
    const quotes = await db.query(
      'SELECT ' +
        fields +
        ' FROM quotes WHERE clinic_id=$1 AND ($2::uuid IS NULL OR patient_id=$2) ORDER BY number DESC',
      values,
    )
    const payments = await db.query(
      'SELECT ' +
        receiptFields +
        receiptFrom +
        ' WHERE r.clinic_id=$1 AND ($2::uuid IS NULL OR r.patient_id=$2) ORDER BY paid_on DESC,number DESC',
      values,
    )
    const closures = await db.query(
      `SELECT c.id,to_char(c.day,'YYYY-MM-DD') AS day,c.expected::float8 AS expected,c.count,
      c.cash_count::float8 AS "cashCount",c.note,u.name AS author,c.created_at AS "createdAt"
      FROM cash_closures c LEFT JOIN "user" u ON u.id=c.author_id WHERE clinic_id=$1 AND reopened_at IS NULL ORDER BY day DESC`,
      [clinicId],
    )
    return { quotes: quotes.rows, payments: payments.rows, closures: pid ? [] : closures.rows }
  })
  res.json(data)
})
function values(clinicId: string, q: QuoteInput) {
  return [
    clinicId,
    q.patientId,
    q.title,
    q.date,
    JSON.stringify(q.items),
    JSON.stringify(q.schedule),
    q.comment,
  ]
}
export async function insertQuote(
  db: PoolClient,
  clinicId: string,
  q: QuoteInput,
  state: QuoteState = 'draft',
) {
  const { rows } = await db.query<Quote>(
    `WITH serial AS (UPDATE clinics SET next_quote=next_quote+1 WHERE id=$1 RETURNING next_quote-1 AS n)
    INSERT INTO quotes(clinic_id,patient_id,title,issued_on,items,schedule,comment,number,status)
    SELECT $1,$2,$3,$4,$5,$6,$7,n,$8 FROM serial RETURNING ${fields}`,
    [...values(clinicId, q), state],
  )
  return rows[0]
}
financeRouter.post('/quotes', async (req, res) => {
  requirePractitioner(req)
  const { clinicId } = req.ctx
  const input = quoteSchema.parse(req.body)
  const result = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    await activePatient(db, clinicId, input.patientId)
    const quote = await insertQuote(db, clinicId, input)
    await audit(db, req.ctx, 'Devis ' + quoteNumber(quote.number) + ' créé', quote.patientId)
    return quote
  })
  res.status(201).json(result)
})
export async function lockQuote(db: PoolClient, clinicId: string, id: string, version: number) {
  await scheduleLock(db, clinicId)
  const { rows } = await db.query<Quote>(
    'SELECT ' + fields + ' FROM quotes WHERE clinic_id=$1 AND id=$2 FOR UPDATE',
    [clinicId, id],
  )
  const q = rows[0]
  if (!q) throw absent()
  if (q.version !== version) throw conflict()
  await activePatient(db, clinicId, q.patientId)
  return q
}
async function alreadyPaid(db: PoolClient, clinicId: string, quoteId: string) {
  const { rows } = await db.query(
    'SELECT COALESCE(sum(amount),0)::int AS amount FROM receipts WHERE clinic_id=$1 AND quote_id=$2',
    [clinicId, quoteId],
  )
  return rows[0].amount as number
}
financeRouter.put('/quotes/:id', async (req, res) => {
  requirePractitioner(req)
  const { clinicId } = req.ctx
  const id = idSchema.parse(req.params.id)
  const { quote, version } = z.object({ quote: quoteSchema, version: versionSchema }).parse(req.body)
  const result = await transaction(async (db) => {
    const current = await lockQuote(db, clinicId, id, version)
    if (current.status !== 'draft' || current.patientId !== quote.patientId) throw conflict()
    const { rows } = await db.query(
      `UPDATE quotes SET title=$3,issued_on=$4,items=$5,schedule=$6,comment=$7,version=version+1
      WHERE clinic_id=$1 AND patient_id=$2 AND id=$8 RETURNING ${fields}`,
      [...values(clinicId, quote), id],
    )
    await audit(db, req.ctx, 'Devis ' + quoteNumber(current.number) + ' modifié', quote.patientId)
    return rows[0]
  })
  res.json(result)
})
financeRouter.patch('/quotes/:id', async (req, res) => {
  requirePractitioner(req)
  const id = idSchema.parse(req.params.id)
  const { clinicId } = req.ctx
  const { status, version } = changeQuoteSchema.parse(req.body)
  const result = await transaction(async (db) => {
    const q = await lockQuote(db, clinicId, id, version)
    if (!quoteTransitions[q.status].includes(status)) throw conflict()
    if (status === 'cancelled' && (await alreadyPaid(db, clinicId, id)) !== 0)
      throw new HttpError(
        409,
        'Des règlements existent sur ce devis. Vérifiez le solde avant toute annulation.',
      )
    if (status === 'cancelled') {
      const remaining = await db.query(
        'SELECT 1 FROM bills WHERE clinic_id=$1 AND quote_id=$2 HAVING sum(amount)>0',
        [clinicId, id],
      )
      if (remaining.rowCount)
        throw new HttpError(
          409,
          'Émettez les avoirs correspondant aux factures avant d’annuler le devis.',
        )
    }
    const { rows } = await db.query(
      'UPDATE quotes SET status=$3,version=version+1 WHERE clinic_id=$1 AND id=$2 RETURNING ' + fields,
      [clinicId, id, status],
    )
    await audit(db, req.ctx, 'Devis ' + quoteNumber(q.number) + ' · ' + quoteStates[status], q.patientId)
    return rows[0]
  })
  res.json(result)
})
export async function recordPayment(
  db: PoolClient,
  clinicId: string,
  userId: string,
  q: Quote,
  input: Omit<PaymentInput, 'version'>,
  reversal: string | null = null,
  bundleId: string | null = null,
) {
  if (q.status !== 'accepted')
    throw new HttpError(409, 'Seul un devis accepté peut recevoir un règlement.')
  const closed = await db.query(
    'SELECT 1 FROM cash_closures WHERE clinic_id=$1 AND day=$2 AND reopened_at IS NULL',
    [clinicId, input.date],
  )
  if (closed.rowCount)
    throw new HttpError(
      409,
      'Cette journée est clôturée. Le responsable peut la rouvrir dans le journal de caisse.',
    )
  if (q.date > input.date) throw new HttpError(422, 'La date du règlement précède le devis.')
  const paid = await alreadyPaid(db, clinicId, q.id)
  if (paid + input.amount > totalPrice(q.items) || paid + input.amount < 0)
    throw new HttpError(409, 'Montant incompatible avec le solde du devis.')
  const result = await db.query(
    `WITH serial AS (UPDATE clinics SET next_payment=next_payment+1 WHERE id=$1 RETURNING next_payment-1 AS n)
    INSERT INTO receipts(clinic_id,patient_id,quote_id,author_id,paid_on,amount,method,payer,memo,reversal_of,bundle_id,number)
    SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,n FROM serial RETURNING id,number`,
    [
      clinicId,
      q.patientId,
      q.id,
      userId,
      input.date,
      input.amount,
      input.method,
      input.payer,
      input.memo,
      reversal,
      bundleId,
    ],
  )
  await db.query('UPDATE quotes SET version=version+1 WHERE clinic_id=$1 AND id=$2', [clinicId, q.id])
  return result.rows[0]
}
financeRouter.post('/quotes/:id/payments', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const input = paymentSchema.parse(req.body)
  const { clinicId } = req.ctx
  const result = await transaction(async (db) => {
    const q = await lockQuote(db, clinicId, id, input.version)
    const entry = await recordPayment(db, clinicId, req.actor.id, q, input)
    await audit(db, req.ctx, 'Règlement enregistré · ' + quoteNumber(q.number), q.patientId)
    return entry
  })
  res.status(201).json(result)
})
financeRouter.post('/quotes/:id/payments/:paymentId/reverse', async (req, res) => {
  requirePractitioner(req)
  const id = idSchema.parse(req.params.id)
  const paymentId = idSchema.parse(req.params.paymentId)
  const { version, reason } = reverseSchema.parse(req.body)
  const { clinicId } = req.ctx
  const result = await transaction(async (db) => {
    const q = await lockQuote(db, clinicId, id, version)
    const { rows } = await db.query<Payment>(
      'SELECT ' +
        receiptFields +
        receiptFrom +
        ` WHERE r.id=$1 AND r.clinic_id=$2 AND quote_id=$3 AND reversal_of IS NULL
      AND NOT EXISTS(SELECT 1 FROM receipts WHERE reversal_of=$1)`,
      [paymentId, clinicId, id],
    )
    const original = rows[0]
    if (!original) throw conflict()
    const attached = await db.query(
      'SELECT 1 FROM deposit_items WHERE clinic_id=$1 AND receipt_id=$2 AND NOT released',
      [clinicId, paymentId],
    )
    if (attached.rowCount)
      throw new HttpError(
        409,
        'Cette écriture figure dans une remise. Le responsable doit d’abord annuler la remise concernée.',
      )
    const entry = await recordPayment(
      db,
      clinicId,
      req.actor.id,
      q,
      {
        date: today(),
        amount: -original.amount,
        method: original.method,
        payer: original.payer,
        memo: reason,
      },
      paymentId,
    )
    await audit(db, req.ctx, 'Règlement corrigé · ' + quoteNumber(q.number), q.patientId)
    return entry
  })
  res.status(201).json(result)
})
financeRouter.post('/cash/close', async (req, res) => {
  requireOwner(req)
  const { clinicId } = req.ctx
  const data = closureSchema.parse(req.body)
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const { rows } = await db.query(
      'SELECT COALESCE(sum(amount),0)::float8 AS expected,count(*)::int AS count FROM receipts WHERE clinic_id=$1 AND paid_on=$2',
      [clinicId, data.day],
    )
    if (rows[0].expected !== data.expected || rows[0].count !== data.count) throw conflict()
    await db.query(
      'INSERT INTO cash_closures(clinic_id,author_id,day,expected,count,cash_count,note) VALUES($1,$2,$3,$4,$5,$6,$7)',
      [clinicId, req.actor.id, data.day, data.expected, data.count, data.cashCount, data.note],
    )
    await audit(db, req.ctx, 'Journée de caisse clôturée · ' + formatDay(data.day))
  })
  res.status(201).json({ ok: true })
})
financeRouter.post('/cash/:id/reopen', async (req, res) => {
  requireOwner(req)
  const { clinicId } = req.ctx
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const result = await db.query(
      "UPDATE cash_closures SET reopened_at=now() WHERE clinic_id=$1 AND id=$2 AND reopened_at IS NULL RETURNING to_char(day,'DD/MM/YYYY') AS day",
      [clinicId, idSchema.parse(req.params.id)],
    )
    if (!result.rowCount) throw conflict()
    await audit(db, req.ctx, 'Journée de caisse rouverte · ' + result.rows[0].day)
  })
  res.json({ ok: true })
})

const templateFields = 'id,spec,version,archived'
financeRouter.get('/quote-templates', async (req, res) => {
  requirePractitioner(req)
  const { rows } = await pool.query(
    'SELECT ' +
      templateFields +
      ' FROM quote_templates WHERE clinic_id=$1 ORDER BY archived,updated_at DESC,id',
    [req.ctx.clinicId],
  )
  res.json(rows)
})
financeRouter.post('/quote-templates', async (req, res) => {
  requireOwner(req)
  const spec = quoteTemplateSchema.parse(req.body)
  const result = await transaction(async (db) => {
    const { rows } = await db.query(
      'INSERT INTO quote_templates(clinic_id,spec) VALUES ($1,$2) RETURNING ' + templateFields,
      [req.ctx.clinicId, spec],
    )
    await audit(db, req.ctx, 'Modèle de devis ajouté au catalogue')
    return rows[0]
  })
  res.status(201).json(result)
})
financeRouter.patch('/quote-templates/:id', async (req, res) => {
  requireOwner(req)
  const { clinicId } = req.ctx
  const id = idSchema.parse(req.params.id)
  const input = z
    .union([
      z.object({ version: versionSchema, archived: z.boolean() }).strict(),
      z.object({ version: versionSchema, spec: quoteTemplateSchema }).strict(),
    ])
    .parse(req.body)
  const result = await transaction(async (db) => {
    const {
      rows: [current],
    } = await db.query(
      'SELECT version,archived FROM quote_templates WHERE clinic_id=$1 AND id=$2 FOR UPDATE',
      [clinicId, id],
    )
    if (!current) throw absent()
    if (current.version !== input.version || ('spec' in input && current.archived)) throw conflict()
    const { rows } = await db.query(
      'UPDATE quote_templates SET spec=COALESCE($3::jsonb,spec),archived=COALESCE($4,archived),version=version+1,updated_at=now() WHERE clinic_id=$1 AND id=$2 RETURNING ' +
        templateFields,
      [clinicId, id, 'spec' in input ? input.spec : null, 'archived' in input ? input.archived : null],
    )
    await audit(
      db,
      req.ctx,
      'Modèle de devis ' + ('spec' in input ? 'modifié' : input.archived ? 'archivé' : 'restauré'),
    )
    return rows[0]
  })
  res.json(result)
})

financeRouter.post('/cash/split', async (req, res) => {
  const { clinicId } = req.ctx
  const { parts, ...input } = groupPaymentSchema.parse(req.body)
  const result = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const bundleId = randomUUID()
    const receipts = []
    for (const part of parts) {
      const q = await lockQuote(db, clinicId, part.quoteId, part.version)
      const record = await recordPayment(
        db,
        clinicId,
        req.actor.id,
        q,
        { ...input, amount: part.amount },
        null,
        bundleId,
      )
      await audit(
        db,
        req.ctx,
        'Règlement groupé ' + bundleNumber(bundleId) + ' · ' + quoteNumber(q.number),
        q.patientId,
      )
      receipts.push({ quoteId: q.id, number: record.number, amount: part.amount })
    }
    return { bundleId, receipts }
  })
  res.status(201).json(result)
})
