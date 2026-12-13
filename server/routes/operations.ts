import { Router } from 'express'
import { z } from 'zod'
import type { PoolClient } from 'pg'
import { pool, transaction } from '../db.ts'
import { absent, audit, conflict, HttpError } from '../http.ts'
import { idSchema, versionSchema } from '../../shared/models.ts'
import {
  labSchema,
  labStates,
  labShipment,
  movementSchema,
  countSchema,
  countNumber,
  stockSchema,
  type LabInput,
  type StockInput,
} from '../../shared/operations.ts'
import { activePatient } from './patients.ts'
import { scheduleLock } from './planning.ts'

export const operationsRouter = Router({ mergeParams: true })
const labFields = `o.id,o.patient_id AS "patientId",o.visit_id AS "visitId",o.product,o.supplier,o.reference,o.tracking,o.lot,o.serial,
  to_char(o.due,'YYYY-MM-DD') AS due,o.status,o.comment,o.version,u.name AS author,
  o.created_at AS "createdAt",o.updated_at AS "updatedAt"`
operationsRouter.get('/lab', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT ${labFields} FROM lab_orders o LEFT JOIN "user" u ON u.id=o.author_id WHERE clinic_id=$1 ORDER BY due,created_at`,
    [req.ctx.clinicId],
  )
  res.json(rows)
})
export async function writeOrder(
  db: PoolClient,
  clinicId: string,
  userId: string,
  data: LabInput,
  id?: string,
  version?: number,
) {
  await activePatient(db, clinicId, data.patientId)
  if (data.visitId) {
    const { rowCount } = await db.query(
      'SELECT id FROM visits WHERE clinic_id=$1 AND patient_id=$2 AND id=$3',
      [clinicId, data.patientId, data.visitId],
    )
    if (!rowCount) throw new HttpError(422, 'Ce rendez-vous ne correspond pas au patient.')
  }
  const params = [
    clinicId,
    data.patientId,
    data.visitId,
    data.product,
    data.supplier,
    data.reference,
    data.due,
    data.status,
    data.comment,
    userId,
    data.tracking,
    data.lot,
    data.serial,
  ]
  const result = id
    ? await db.query(
        `UPDATE lab_orders SET visit_id=$3,product=$4,supplier=$5,reference=$6,due=$7,status=$8,comment=$9,author_id=$10,tracking=$11,lot=$12,serial=$13,
      updated_at=now(),version=version+1 WHERE clinic_id=$1 AND patient_id=$2 AND id=$14 AND version=$15 RETURNING id`,
        [...params, id, version],
      )
    : await db.query(
        'INSERT INTO lab_orders(clinic_id,patient_id,visit_id,product,supplier,reference,due,status,comment,author_id,tracking,lot,serial) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id',
        params,
      )
  if (!result.rowCount) throw conflict()
  return result.rows[0]
}
operationsRouter.post('/lab', async (req, res) => {
  const data = labSchema.parse(req.body)
  const result = await transaction(async (db) => {
    const row = await writeOrder(db, req.ctx.clinicId, req.actor.id, data)
    await audit(db, req.ctx, 'Commande de laboratoire créée', data.patientId)
    return row
  })
  res.status(201).json(result)
})
operationsRouter.put('/lab/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { order, version } = z.object({ order: labSchema, version: versionSchema }).parse(req.body)
  await transaction(async (db) => {
    await writeOrder(db, req.ctx.clinicId, req.actor.id, order, id, version)
    await audit(db, req.ctx, 'Laboratoire · ' + labStates[order.status], order.patientId)
  })
  res.json({ ok: true })
})
operationsRouter.get('/inventory', async (req, res) => {
  const { clinicId } = req.ctx
  const items = await transaction(async (db) => {
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
    const { rows } = await db.query(
      `SELECT id,details,quantity,version,archived,is_example AS "isExample" FROM supplies
      WHERE clinic_id=$1 ORDER BY lower(details->>'label'),lower(details->>'lot')`,
      [clinicId],
    )
    const history = await db.query(
      `SELECT e.id,e.supply_id AS "supplyId",e.patient_id AS "patientId",e.delta,e.balance,e.memo,e.snapshot,
      u.name AS author,e.created_at AS "createdAt" FROM stock_entries e LEFT JOIN "user" u ON u.id=e.author_id
      WHERE clinic_id=$1 ORDER BY e.created_at DESC`,
      [clinicId],
    )
    return {
      supplies: rows.map(({ details, ...item }) => ({ ...details, ...item })),
      history: history.rows,
    }
  })
  res.json(items)
})
async function verifyLot(
  db: PoolClient,
  clinicId: string,
  input: StockInput,
  ignore: string | null = null,
) {
  const duplicate = await db.query(
    `SELECT id FROM supplies WHERE clinic_id=$1 AND id IS DISTINCT FROM $2 AND NOT archived
    AND lower(details->>'label')=lower($3) AND lower(details->>'lot')=lower($4) AND lower(details->>'supplier')=lower($5)`,
    [clinicId, ignore, input.label, input.lot, input.supplier],
  )
  if (duplicate.rowCount)
    throw new HttpError(
      409,
      'Ce produit et ce lot sont déjà enregistrés pour ce fournisseur. Ajoutez une entrée de stock.',
    )
}
export async function addSupply(
  db: PoolClient,
  clinicId: string,
  userId: string,
  item: StockInput,
  quantity: number,
  example = false,
) {
  if (!example) await verifyLot(db, clinicId, item)
  const { rows } = await db.query(
    'INSERT INTO supplies(clinic_id,details,quantity,is_example) VALUES($1,$2,$3,$4) RETURNING id',
    [clinicId, item, quantity, example],
  )
  if (quantity)
    await db.query(
      "INSERT INTO stock_entries(clinic_id,supply_id,author_id,delta,balance,memo,snapshot) VALUES($1,$2,$3,$4,$4,'Stock initial',$5)",
      [clinicId, rows[0].id, userId, quantity, item],
    )
  return rows[0]
}
operationsRouter.post('/inventory', async (req, res) => {
  const { clinicId } = req.ctx
  const { supply, quantity } = z
    .object({ supply: stockSchema, quantity: z.number().int().min(0).max(1000000) })
    .parse(req.body)
  const result = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const row = await addSupply(db, clinicId, req.actor.id, supply, quantity)
    await audit(db, req.ctx, 'Référence de stock créée')
    return row
  })
  res.status(201).json(result)
})
operationsRouter.put('/inventory/:id', async (req, res) => {
  const { clinicId } = req.ctx
  const id = idSchema.parse(req.params.id)
  const { supply, archived, version } = z
    .object({ supply: stockSchema, archived: z.boolean(), version: versionSchema })
    .parse(req.body)
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    if (!archived) await verifyLot(db, clinicId, supply, id)
    const result = await db.query(
      'UPDATE supplies SET details=$4,archived=$5,version=version+1 WHERE clinic_id=$1 AND id=$2 AND version=$3',
      [clinicId, id, version, supply, archived],
    )
    if (!result.rowCount) throw conflict()
    await audit(db, req.ctx, archived ? 'Référence de stock archivée' : 'Référence de stock mise à jour')
  })
  res.json({ ok: true })
})
operationsRouter.post('/inventory/:id/movements', async (req, res) => {
  const { clinicId } = req.ctx
  const id = idSchema.parse(req.params.id)
  const { delta, version, memo, patientId } = movementSchema.parse(req.body)
  await transaction(async (db) => {
    if (patientId) await activePatient(db, clinicId, patientId)
    const { rows } = await db.query(
      'SELECT quantity,version,archived,details FROM supplies WHERE clinic_id=$1 AND id=$2 FOR UPDATE',
      [clinicId, id],
    )
    const item = rows[0]
    if (!item) throw absent()
    if (item.archived || item.version !== version) throw conflict()
    const balance = item.quantity + delta
    if (balance < 0) throw new HttpError(409, 'Le stock disponible est insuffisant.')
    if (balance > 1000000) throw new HttpError(422, 'Quantité trop grande pour ce lot.')
    await db.query('UPDATE supplies SET quantity=$3,version=version+1 WHERE clinic_id=$1 AND id=$2', [
      clinicId,
      id,
      balance,
    ])
    await db.query(
      'INSERT INTO stock_entries(clinic_id,supply_id,patient_id,author_id,delta,balance,memo,snapshot) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
      [clinicId, id, patientId, req.actor.id, delta, balance, memo, item.details],
    )
    await audit(db, req.ctx, delta > 0 ? 'Entrée de stock' : 'Sortie de stock', patientId)
  })
  res.status(201).json({ ok: true })
})

operationsRouter.get('/inventory/counts', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT c.id,c.number,c.memo,c.created_at AS "createdAt",u.name AS author,
 json_agg(i.snapshot || jsonb_build_object('id',i.supply_id,'actual',i.actual,'expected',i.expected) ORDER BY i.snapshot->>'label',i.supply_id) AS entries
 FROM inventory_counts c JOIN counted_supplies i ON i.clinic_id=c.clinic_id AND i.count_id=c.id
 LEFT JOIN "user" u ON u.id=c.author_id WHERE c.clinic_id=$1 GROUP BY c.id,u.name ORDER BY c.number DESC`,
    [req.ctx.clinicId],
  )
  res.json(rows)
})
operationsRouter.post('/inventory/counts', async (req, res) => {
  const { entries, memo } = countSchema.parse(req.body)
  const { clinicId } = req.ctx
  const result = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const {
      rows: [record],
    } = await db.query(
      `WITH serial AS (UPDATE clinics SET next_count=next_count+1 WHERE id=$1 RETURNING next_count-1 AS n)
  INSERT INTO inventory_counts(clinic_id,number,memo,author_id) SELECT $1,n,$2,$3 FROM serial RETURNING id,number`,
      [clinicId, memo, req.actor.id],
    )
    const batch = JSON.stringify(entries)
    const rows = await db.query(
      `WITH incoming AS (SELECT * FROM jsonb_to_recordset($3::jsonb) AS a(id uuid, version int, actual int)),
  locked AS (
   SELECT s.id,s.details,s.quantity,i.actual FROM supplies s JOIN incoming i ON s.id=i.id AND s.version=i.version
   WHERE s.clinic_id=$1 AND NOT s.archived ORDER BY s.id FOR UPDATE OF s
  )
  INSERT INTO counted_supplies(clinic_id,count_id,supply_id,snapshot,expected,actual)
  SELECT $1,$2,id,details,quantity,actual FROM locked`,
      [clinicId, record.id, batch],
    )
    if (rows.rowCount !== entries.length)
      throw new HttpError(
        409,
        'Au moins un lot a changé depuis le début du comptage. Vérifiez le stock et recommencez. Aucun ajustement n’a été enregistré.',
      )
    const changed = await db.query(
      `UPDATE supplies s SET quantity=i.actual,version=s.version+1 FROM counted_supplies i
   WHERE i.clinic_id=$1 AND i.count_id=$2 AND i.clinic_id=s.clinic_id AND i.supply_id=s.id AND i.expected<>i.actual`,
      [clinicId, record.id],
    )
    const code = countNumber(record.number)
    await db.query(
      `INSERT INTO stock_entries(clinic_id,supply_id,author_id,delta,balance,memo,snapshot)
  SELECT $1,supply_id,$3,actual-expected,actual,$4,snapshot FROM counted_supplies
  WHERE clinic_id=$1 AND count_id=$2 AND actual<>expected`,
      [clinicId, record.id, req.actor.id, 'Comptage ' + code + (memo ? ' · ' + memo : '')],
    )
    await audit(
      db,
      req.ctx,
      'Comptage ' + code + ' · ' + entries.length + ' lot(s), ' + changed.rowCount + ' écart(s)',
    )
    return { ...record, changed: changed.rowCount }
  })
  res.status(201).json(result)
})

operationsRouter.get('/lab/:id/changes', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT c.version,c.data,c.changed_at AS "changedAt",u.name AS author FROM lab_changes c
 LEFT JOIN "user" u ON u.id=c.author_id WHERE clinic_id=$1 AND order_id=$2 ORDER BY version DESC`,
    [req.ctx.clinicId, idSchema.parse(req.params.id)],
  )
  if (!rows.length) throw absent()
  res.json(rows)
})
operationsRouter.post('/lab/ship', async (req, res) => {
  const { clinicId } = req.ctx
  const { orders, tracking } = labShipment.parse(req.body)
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const { rows } = await db.query(
      `WITH send AS (SELECT * FROM jsonb_to_recordset($2::jsonb) AS a(id uuid,version int))
    UPDATE lab_orders o SET status='ordered',tracking=CASE WHEN $3='' THEN o.tracking ELSE $3 END,
      version=o.version+1,author_id=$4,updated_at=now() FROM send i,patients p
    WHERE o.clinic_id=$1 AND o.id=i.id AND o.version=i.version AND o.status='planned'
      AND p.clinic_id=$1 AND p.id=o.patient_id AND p.archived_at IS NULL
    RETURNING o.patient_id,o.supplier`,
      [clinicId, JSON.stringify(orders), tracking, req.actor.id],
    )
    if (rows.length !== orders.length) throw conflict()
    if (new Set(rows.map((r) => r.supplier)).size !== 1)
      throw new HttpError(422, 'Regroupez les commandes par laboratoire.')
    for (const id of new Set(rows.map((r) => r.patient_id)))
      await audit(db, req.ctx, 'Envoi au laboratoire renseigné', id)
  })
  res.json({ ok: true })
})
