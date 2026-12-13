import { Router } from 'express'
import type { PoolClient } from 'pg'
import { pool, transaction } from '../db.ts'
import { absent, audit, conflict, HttpError, requirePractitioner, type Context } from '../http.ts'
import { idSchema, patientName } from '../../shared/models.ts'
import { today } from '../../shared/dates.ts'
import { quoteNumber, type Quote } from '../../shared/finance.ts'
import {
  addAmounts,
  billNumber,
  creditable,
  creditCopy,
  creditSchema,
  invoiceCopy,
  invoiceSchema,
  portionsFit,
  unbilled,
  type Bill,
  type BillRecord,
  type BillSnapshot,
  type InvoiceInput,
} from '../../shared/billing.ts'
import { lockQuote } from './finance.ts'

export const billingRouter = Router({ mergeParams: true })
const fields = `id, number, patient_id AS "patientId", quote_id AS "quoteId", parent_id AS "parentId",
  to_char(issued_on,'YYYY-MM-DD') AS date, amount, portions, snapshot->>'author' AS author,
  snapshot->>'patient' AS patient, (snapshot->>'patientNumber')::int AS "patientNumber",
  (snapshot->>'quoteNumber')::int AS "quoteNumber", (snapshot#>>'{original,number}')::int AS "parentNumber"`

billingRouter.get('/bills', async (req, res) => {
  const patient = req.query.patient ? idSchema.parse(req.query.patient) : null
  const quote = req.query.quote ? idSchema.parse(req.query.quote) : null
  const data = await pool.query<Bill>(
    `SELECT ${fields} FROM bills WHERE clinic_id=$1
    AND ($2::uuid IS NULL OR patient_id=$2) AND ($3::uuid IS NULL OR quote_id=$3) ORDER BY number DESC`,
    [req.ctx.clinicId, patient, quote],
  )
  res.json(data.rows)
})
async function readBill(db: Pick<PoolClient, 'query'>, clinicId: string, id: string) {
  const data = await db.query<BillRecord>(
    `SELECT ${fields},snapshot FROM bills WHERE clinic_id=$1 AND id=$2`,
    [clinicId, id],
  )
  if (!data.rows[0]) throw absent()
  return data.rows[0]
}
billingRouter.get('/bills/:id', async (req, res) => {
  res.json(await readBill(pool, req.ctx.clinicId, idSchema.parse(req.params.id)))
})

async function history(db: PoolClient, clinicId: string, q: Quote) {
  if (q.status !== 'accepted') throw new HttpError(409, 'Seul un devis accepté peut être facturé.')
  return (
    await db.query<Pick<Bill, 'id' | 'parentId' | 'quoteId' | 'portions'>>(
      'SELECT id,quote_id AS "quoteId",parent_id AS "parentId",portions FROM bills WHERE clinic_id=$1 AND quote_id=$2',
      [clinicId, q.id],
    )
  ).rows
}

// The caller holds the cabinet, quote and patient locks. Number allocation and version
// increment must commit with the document, even on an attempted duplicate submission.
async function recordBill(
  db: PoolClient,
  ctx: Context,
  q: Quote,
  snapshot: BillSnapshot,
  parentId: string | null,
) {
  const portions = snapshot.lines.map(({ line, amount }) => ({ line, amount }))
  const amount = addAmounts(portions) * (parentId ? -1 : 1)
  const { rows } = await db.query<BillRecord>(
    `WITH serial AS (UPDATE clinics SET next_bill=next_bill+1 WHERE id=$1 RETURNING next_bill-1 AS n)
    INSERT INTO bills(clinic_id,patient_id,quote_id,author_id,number,issued_on,parent_id,amount,portions,snapshot)
    SELECT $1,$2,$3,$4,n,$5,$6,$7,$8,$9 FROM serial RETURNING ${fields},snapshot`,
    [
      ctx.clinicId,
      q.patientId,
      q.id,
      ctx.user.id,
      today(),
      parentId,
      amount,
      JSON.stringify(portions),
      JSON.stringify(snapshot),
    ],
  )
  await db.query('UPDATE quotes SET version=version+1 WHERE clinic_id=$1 AND id=$2', [
    ctx.clinicId,
    q.id,
  ])
  const result = rows[0]
  await audit(
    db,
    ctx,
    (parentId ? 'Avoir ' : 'Facture ') + billNumber(result) + ' · devis ' + quoteNumber(q.number),
    q.patientId,
  )
  return result
}

export async function issueInvoice(db: PoolClient, ctx: Context, q: Quote, input: InvoiceInput) {
  const list = await history(db, ctx.clinicId, q)
  if (input.performedOn < q.date || input.performedOn > today())
    throw new HttpError(422, 'La prestation doit être datée entre le devis et aujourd’hui.')
  if (!portionsFit(input.portions, unbilled(q, list)))
    throw new HttpError(409, 'Vérifiez les montants restant à facturer pour chaque prestation.')
  const { rows } = await db.query(
    `SELECT c.version AS clinic_version,c.name,c.settings,p.version,p.number,
    p.profile->>'firstName' AS "firstName",p.profile->>'lastName' AS "lastName"
    FROM clinics c JOIN patients p ON p.clinic_id=c.id WHERE c.id=$1 AND p.id=$2`,
    [ctx.clinicId, q.patientId],
  )
  const data = rows[0]
  if (!data || data.version !== input.patientVersion || data.clinic_version !== input.clinicVersion)
    throw conflict()
  const snapshot = invoiceCopy(data, patientName(data), data.number, ctx.user.name, q, input)
  return recordBill(db, ctx, q, snapshot, null)
}

billingRouter.post('/quotes/:id/bills', async (req, res) => {
  requirePractitioner(req)
  const id = idSchema.parse(req.params.id)
  const input = invoiceSchema.parse(req.body)
  const data = await transaction(async (db) => {
    const q = await lockQuote(db, req.ctx.clinicId, id, input.version)
    return issueInvoice(db, req.ctx, q, input)
  })
  res.status(201).json(data)
})
billingRouter.post('/quotes/:id/bills/:billId/credits', async (req, res) => {
  requirePractitioner(req)
  const id = idSchema.parse(req.params.id)
  const parentId = idSchema.parse(req.params.billId)
  const input = creditSchema.parse(req.body)
  const data = await transaction(async (db) => {
    const q = await lockQuote(db, req.ctx.clinicId, id, input.version)
    const parent = await readBill(db, req.ctx.clinicId, parentId)
    if (parent.quoteId !== id || parent.patientId !== q.patientId || parent.parentId) throw absent()
    const list = await history(db, req.ctx.clinicId, q)
    if (!portionsFit(input.portions, creditable(parent, list, q.items.length)))
      throw new HttpError(409, 'Cet avoir dépasse le montant disponible sur une ligne de la facture.')
    return recordBill(db, req.ctx, q, creditCopy(parent, req.ctx.user.name, input), parentId)
  })
  res.status(201).json(data)
})
