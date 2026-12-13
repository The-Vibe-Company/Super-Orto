import { Router } from 'express'
import type { PoolClient } from 'pg'
import { pool, transaction } from '../db.ts'
import { absent, conflict, HttpError, audit, requireOwner, type Context } from '../http.ts'
import { idSchema } from '../../shared/models.ts'
import {
  changePurchase,
  purchaseInfo,
  purchaseNumber,
  purchaseSchema,
  supplyFromLine,
  type Purchase,
  type PurchaseInput,
} from '../../shared/purchases.ts'
import { addExpenseSchema } from '../../shared/expenses.ts'
import type { StockInput } from '../../shared/operations.ts'
import { scheduleLock } from './planning.ts'
import { addSupply } from './operations.ts'
import { insertExpenses } from './expenses.ts'

export const purchasesRouter = Router({ mergeParams: true })
async function readPurchases(db: Pick<PoolClient, 'query'>, ctx: Context, id: string | null = null) {
  const { rows } = await db.query<Omit<Purchase, keyof PurchaseInput> & { spec: PurchaseInput }>(
    `
 SELECT p.id,p.number,p.version,p.spec,u.name AS author,p.created_at AS "createdAt",p.ordered_at AS "orderedAt",
 p.cancelled_at AS "cancelledAt",p.cancellation,CASE WHEN $3 AND e.voided_at IS NULL THEN e.id END AS "expenseId",
 COALESCE((SELECT json_agg(jsonb_build_object('id',d.id,'position',d.position,'amount',d.amount,'lot',d.item->>'lot',
 'expiry',d.item->>'expiry','location',d.item->>'location','supplyId',d.supply_id,'createdAt',d.created_at,'author',a.name) ORDER BY d.created_at DESC)
 FROM deliveries d LEFT JOIN "user" a ON a.id=d.author_id WHERE d.clinic_id=p.clinic_id AND d.purchase_id=p.id),'[]') AS deliveries
 FROM purchases p LEFT JOIN "user" u ON u.id=p.author_id LEFT JOIN expenses e ON e.clinic_id=p.clinic_id AND e.id=p.expense_id
 WHERE p.clinic_id=$1 AND ($2::uuid IS NULL OR p.id=$2) ORDER BY p.number DESC`,
    [ctx.clinicId, id, ctx.role === 'owner'],
  )
  return rows.map(({ spec, ...fields }) => ({ ...spec, ...fields }))
}
purchasesRouter.get('/purchases', async (req, res) => {
  res.json(await readPurchases(pool, req.ctx))
})
purchasesRouter.post('/purchases', async (req, res) => {
  const spec = purchaseSchema.parse(req.body)
  const { clinicId } = req.ctx
  const result = await transaction(async (db) => {
    const {
      rows: [created],
    } = await db.query(
      `WITH serial AS (UPDATE clinics SET next_purchase=next_purchase+1 WHERE id=$1 RETURNING next_purchase-1 AS n)
  INSERT INTO purchases(clinic_id,number,spec,author_id) SELECT $1,n,$2,$3 FROM serial RETURNING id,number`,
      [clinicId, spec, req.actor.id],
    )
    await audit(db, req.ctx, 'Commande fournisseur ' + purchaseNumber(created.number) + ' préparée')
    return created
  })
  res.status(201).json(result)
})
async function receive(
  db: PoolClient,
  ctx: Context,
  p: Purchase,
  item: StockInput,
  amount: number,
  position: number,
) {
  const { clinicId, user } = ctx
  const {
    rows: [match],
  } = await db.query<{ id: string; quantity: number; details: StockInput }>(
    `SELECT id,quantity,details FROM supplies WHERE clinic_id=$1 AND NOT archived
  AND lower(details->>'supplier')=lower($2) AND lower(details->>'label')=lower($3) AND lower(details->>'lot')=lower($4) FOR UPDATE`,
    [clinicId, item.supplier, item.label, item.lot],
  )
  if (
    match &&
    (['code', 'unit', 'expiry', 'location'] as const).some((k) => match.details[k] !== item[k])
  )
    throw new HttpError(
      409,
      'Ce lot existe déjà avec une référence, une unité, un emplacement ou une date différente. Vérifiez la livraison.',
    )
  const supply = match?.id ?? (await addSupply(db, clinicId, user.id, item, 0)).id
  const next = (match?.quantity ?? 0) + amount
  if (next > 1000000) throw new HttpError(422, 'La quantité totale dépasse la limite de ce lot.')
  await db.query('UPDATE supplies SET quantity=$3,version=version+1 WHERE clinic_id=$1 AND id=$2', [
    clinicId,
    supply,
    next,
  ])
  await db.query(
    'INSERT INTO stock_entries(clinic_id,supply_id,author_id,delta,balance,memo,snapshot) VALUES($1,$2,$3,$4,$5,$6,$7)',
    [
      clinicId,
      supply,
      user.id,
      amount,
      next,
      'Livraison ' + purchaseNumber(p.number),
      match?.details ?? item,
    ],
  )
  await db.query(
    'INSERT INTO deliveries(clinic_id,purchase_id,position,amount,item,supply_id,author_id) VALUES($1,$2,$3,$4,$5,$6,$7)',
    [clinicId, p.id, position, amount, item, supply, user.id],
  )
}
purchasesRouter.patch('/purchases/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const input = changePurchase.parse(req.body)
  if (input.action === 'expense') requireOwner(req)
  const { clinicId } = req.ctx
  const result = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const [p] = await readPurchases(db, req.ctx, id)
    if (!p) throw absent()
    if (p.version !== input.version) throw conflict()
    const info = purchaseInfo(p)
    if (!info.active && input.action !== 'expense') throw conflict()
    const code = purchaseNumber(p.number)
    let message: string
    switch (input.action) {
      case 'order':
        if (p.orderedAt) throw conflict()
        await db.query('UPDATE purchases SET ordered_at=now() WHERE clinic_id=$1 AND id=$2', [
          clinicId,
          id,
        ])
        message = 'marquée comme commandée'
        break
      case 'edit':
        if (p.orderedAt) throw conflict()
        await db.query('UPDATE purchases SET spec=$3 WHERE clinic_id=$1 AND id=$2', [
          clinicId,
          id,
          input.spec,
        ])
        message = 'modifiée'
        break
      case 'cancel':
        await db.query(
          'UPDATE purchases SET cancellation=$3,cancelled_at=now() WHERE clinic_id=$1 AND id=$2',
          [clinicId, id, input.reason],
        )
        message = p.deliveries.length ? '· reliquat annulé' : 'annulée'
        break
      case 'receive': {
        const d = input.delivery
        const l = info.lines[d.position]
        if (!p.orderedAt || !l || d.amount > l.left)
          throw new HttpError(409, 'La livraison ne correspond pas au reliquat de cette commande.')
        await receive(db, req.ctx, p, supplyFromLine(l, p.supplier, d), d.amount, d.position)
        message = '· livraison enregistrée en stock'
        break
      }
      case 'expense': {
        if (p.expenseId || !['received', 'closed'].includes(info.status)) throw conflict()
        const spec = addExpenseSchema.parse({
          expense: {
            supplier: p.supplier,
            title: 'Commande ' + code,
            reference: input.reference || code,
            dueOn: input.dueOn,
            amount: input.amount,
            category: 'Fournitures',
            memo: 'Issue de la commande ' + code,
          },
        })
        const expenseId = await insertExpenses(db, req.ctx, spec)
        await db.query('UPDATE purchases SET expense_id=$3 WHERE clinic_id=$1 AND id=$2', [
          clinicId,
          id,
          expenseId,
        ])
        message = '· dépense à régler ajoutée'
        break
      }
    }
    await db.query('UPDATE purchases SET version=version+1 WHERE clinic_id=$1 AND id=$2', [clinicId, id])
    await audit(db, req.ctx, 'Commande fournisseur ' + code + ' ' + message)
    return (await readPurchases(db, req.ctx, id))[0]
  })
  res.json(result)
})
