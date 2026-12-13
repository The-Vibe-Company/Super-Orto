import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import type { PoolClient } from 'pg'
import { at, today } from '../../shared/dates.ts'
import { idSchema, profileSchema, type Profile } from '../../shared/models.ts'
import {
  canAdvance,
  careSchema,
  changeItemSchema,
  scheduledMilestones,
  validateCare,
  type CareData,
  type CareInput,
  type CareItem,
  type ChangeSource,
  type Treatment,
} from '../../shared/treatment.ts'
import { pool, transaction } from '../db.ts'
import { absent, audit, conflict, HttpError, requirePractitioner, type Context } from '../http.ts'

export const treatmentRouter = Router({ mergeParams: true })
const base = '/patients/:id/care'
const detail = `SELECT e.id,e.version,e.data,e.series,to_char(e.day,'YYYY-MM-DD') AS day,e.created_at AS "createdAt",
    a.name AS author,to_char(e.done_on,'YYYY-MM-DD') AS "doneOn",d.name AS "doneBy",
    e.withdrawn_at AS "withdrawnAt",w.name AS "withdrawnBy"
    FROM care_items e LEFT JOIN "user" a ON e.author_id=a.id
    LEFT JOIN "user" d ON e.done_by=d.id LEFT JOIN "user" w ON e.withdrawn_by=w.id
    WHERE e.clinic_id=$1 AND e.patient_id=$2`

async function lock(db: PoolClient, clinicId: string, id: string, version: number): Promise<Profile> {
  const {
    rows: [current],
  } = await db.query(
    'SELECT profile,archived_at,version FROM patients WHERE clinic_id=$1 AND id=$2 FOR UPDATE',
    [clinicId, id],
  )
  if (!current) throw absent()
  if (current.archived_at || current.version !== version) throw conflict()
  return profileSchema.parse(current.profile)
}

export async function insertCare(
  db: PoolClient,
  ctx: Context,
  id: string,
  day: string,
  data: CareData,
  series: string | null = null,
) {
  const {
    rows: [item],
  } = await db.query(
    `INSERT INTO care_items(clinic_id,patient_id,author_id,kind,day,data,series) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [ctx.clinicId, id, ctx.user.id, data.kind, day, data, series],
  )
  return item.id as string
}
export async function logProgress(
  db: PoolClient,
  ctx: Context,
  id: string,
  p: Treatment,
  source: ChangeSource,
  day = today(),
  memo = '',
) {
  const { appliance, step, total, stage, nextCheck } = p
  return insertCare(db, ctx, id, day, {
    kind: 'progress',
    source,
    memo,
    appliance,
    step,
    total,
    stage,
    nextCheck,
  })
}
async function setProfile(db: PoolClient, ctx: Context, id: string, p: Profile) {
  await db.query(
    'UPDATE patients SET profile=$3,version=version+1,updated_at=now() WHERE clinic_id=$1 AND id=$2',
    [ctx.clinicId, id, profileSchema.parse(p)],
  )
}
async function addInput(db: PoolClient, ctx: Context, id: string, p: Profile, input: CareInput) {
  const invalid = validateCare(input, p)
  if (invalid) throw new HttpError(422, invalid)
  const { appliance, total } = p
  const { kind, day, memo } = input
  if (kind === 'milestone') {
    const series = input.count > 1 ? randomUUID() : null
    const list = scheduledMilestones(input)
    const snapshots = list.map(({ day, step }) => ({
      day,
      data: { kind, title: input.title, step, appliance, total, memo, initialDay: day },
    }))
    // A series enters the plan in one statement, irrespective of how many dates it spans.
    await db.query(
      `INSERT INTO care_items(clinic_id,patient_id,author_id,kind,day,data,series)
      SELECT $1,$2,$3,'milestone',entry.day,entry.data,$4 FROM jsonb_to_recordset($5::jsonb) AS entry(day date,data jsonb)`,
      [ctx.clinicId, id, ctx.user.id, series, JSON.stringify(snapshots)],
    )
    return input.count === 1 ? 'Étape ajoutée au parcours' : 'Série d’étapes programmée'
  }
  if (kind === 'delivery') {
    const { arch, first, last, lot } = input
    await insertCare(db, ctx, id, day, { kind, first, last, arch, lot, memo, appliance, total })
    return 'Remise d’aligneurs enregistrée'
  }
  p.step = input.step
  p.nextCheck = input.nextCheck
  await logProgress(db, ctx, id, p, 'Progression', day, memo)
  return 'Progression du traitement enregistrée'
}

treatmentRouter.get('/care', async (req, res) => {
  requirePractitioner(req)
  const { rows } = await pool.query(
    `SELECT e.id,e.patient_id AS "patientId",to_char(e.day,'YYYY-MM-DD') AS day,
      e.data->>'title' AS title,(e.data->>'step')::int AS step,e.data->>'appliance' AS appliance
    FROM care_items e JOIN patients p ON p.clinic_id=e.clinic_id AND p.id=e.patient_id
    WHERE e.clinic_id=$1 AND e.kind='milestone' AND e.done_on IS NULL AND e.withdrawn_at IS NULL
      AND p.archived_at IS NULL ORDER BY day,e.created_at`,
    [req.ctx.clinicId],
  )
  res.json(rows)
})
treatmentRouter.get(base, async (req, res) => {
  requirePractitioner(req)
  const { rows } = await pool.query(detail + ' ORDER BY e.day DESC,e.created_at DESC', [
    req.ctx.clinicId,
    idSchema.parse(req.params.id),
  ])
  res.json(rows.map(({ data, ...meta }) => ({ ...data, ...meta })))
})
treatmentRouter.post(base, async (req, res) => {
  requirePractitioner(req)
  const id = idSchema.parse(req.params.id)
  const input = careSchema.parse(req.body)
  await transaction(async (db) => {
    const p = await lock(db, req.ctx.clinicId, id, input.version)
    const label = await addInput(db, req.ctx, id, p, input)
    await setProfile(db, req.ctx, id, p)
    await audit(db, req.ctx, label, id)
  })
  res.status(201).json({ ok: true })
})
treatmentRouter.patch(base + '/:itemId', async (req, res) => {
  requirePractitioner(req)
  const id = idSchema.parse(req.params.id)
  const itemId = idSchema.parse(req.params.itemId)
  const input = changeItemSchema.parse(req.body)
  const { clinicId } = req.ctx
  await transaction(async (db) => {
    const p = await lock(db, clinicId, id, input.version)
    const {
      rows: [raw],
    } = await db.query(detail + ' AND e.id=$3', [clinicId, id, itemId])
    if (!raw) throw absent()
    const item: CareItem = { ...raw.data, ...raw }
    if (
      item.version !== input.itemVersion ||
      item.withdrawnAt ||
      item.kind === 'progress' ||
      item.doneOn
    )
      throw conflict()
    if (input.action !== 'withdraw' && item.kind !== 'milestone') throw conflict()
    if (input.action === 'complete') {
      if (input.advance) {
        if (!canAdvance(item, p) || item.kind !== 'milestone' || item.step === null)
          throw new HttpError(409, 'L’étape actuelle ou le traitement a changé. Vérifiez le dossier.')
        p.step = item.step
        await logProgress(db, req.ctx, id, p, 'Étape validée', input.day, item.title)
      }
      await db.query(
        'UPDATE care_items SET done_on=$4,done_by=$5,version=version+1 WHERE clinic_id=$1 AND patient_id=$2 AND id=$3',
        [clinicId, id, itemId, input.day, req.actor.id],
      )
      await audit(db, req.ctx, 'Étape du parcours réalisée', id)
    } else {
      const series = input.series && item.kind === 'milestone' ? item.series : null
      const condition = `clinic_id=$1 AND patient_id=$2 AND (id=$3 OR (series=$4 AND day>=$5)) AND done_on IS NULL AND withdrawn_at IS NULL`
      const keys = [clinicId, id, itemId, series, item.day]
      if (input.action === 'withdraw') {
        await db.query(
          'UPDATE care_items SET withdrawn_at=now(),withdrawn_by=$6,version=version+1 WHERE ' +
            condition,
          [...keys, req.actor.id],
        )
        await audit(
          db,
          req.ctx,
          item.kind === 'delivery'
            ? 'Remise annulée'
            : series
              ? 'Suite de la série annulée'
              : 'Étape annulée',
          id,
        )
      } else {
        const shift = at(input.day).diff(at(item.day), 'days').days
        if (shift === 0) throw new HttpError(422, 'Choisissez une nouvelle date.')
        const {
          rows: [bounds],
        } = await db.query(
          "SELECT min(day)+$6::integer>=date '1900-01-01' AND max(day)+$6::integer<=date '2100-12-31' AS valid FROM care_items WHERE " +
            condition,
          [...keys, shift],
        )
        if (!bounds?.valid) throw new HttpError(422, 'Ces dates sortent de la période autorisée.')
        await db.query(
          'UPDATE care_items SET day=day+$6::integer,version=version+1 WHERE ' + condition,
          [...keys, shift],
        )
        await audit(
          db,
          req.ctx,
          series ? 'Suite de la série déplacée' : 'Étape du parcours déplacée',
          id,
        )
      }
    }
    await setProfile(db, req.ctx, id, p)
  })
  res.json({ ok: true })
})
