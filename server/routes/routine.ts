import { Router } from 'express'
import { z } from 'zod'
import type { PoolClient } from 'pg'
import { pool, transaction } from '../db.ts'
import { audit, conflict, HttpError, requireOwner } from '../http.ts'
import { today } from '../../shared/dates.ts'
import { suggested, templateSchema, routineEditSchema, type RoutineDay } from '../../shared/routine.ts'
import { scheduleLock } from './planning.ts'
export const routineRouter = Router({ mergeParams: true })
async function read(db: PoolClient | typeof pool, clinic: string, day: string): Promise<RoutineDay> {
  const {
    rows: [result],
  } = await db.query(
    `SELECT COALESCE(d.items,t.items) AS items,COALESCE(d.template_version,t.version,1) AS version,d.checks
    FROM clinics c LEFT JOIN routine_templates t ON c.id=t.clinic_id
    LEFT JOIN routine_days d ON c.id=d.clinic_id AND d.day=$2 WHERE c.id=$1`,
    [clinic, day],
  )
  if (!result) throw conflict()
  const items = day !== today() && !result.checks ? [] : result.items || suggested
  return { day, items, version: result.version, checks: result.checks || {} }
}
async function save(db: PoolClient, clinic: string, { day, checks, items, version }: RoutineDay) {
  await db.query(
    `INSERT INTO routine_days(clinic_id,day,items,checks,template_version) VALUES($1,$2,$3,$4,$5)
    ON CONFLICT(clinic_id,day) DO UPDATE SET items=excluded.items,checks=excluded.checks,template_version=excluded.template_version`,
    [clinic, day, JSON.stringify(items), checks, version],
  )
}
routineRouter.get('/routine', async (req, res) => {
  const day = z.iso
    .date()
    .refine((d) => d >= '1900-01-01' && d <= today())
    .parse(req.query.day || today())
  res.json(await read(pool, req.ctx.clinicId, day))
})
routineRouter.patch('/routine', async (req, res) => {
  const { day, version, key, previous, done } = routineEditSchema.parse(req.body)
  const { clinicId } = req.ctx
  const result = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    if (day !== today()) throw new HttpError(409, 'La journée a changé. Revenez à la date du jour.')
    const list = await read(db, clinicId, day)
    const item = list.items.find((i) => i.key === key)
    if (!item || version !== list.version || (list.checks[key]?.time ?? null) !== previous)
      throw conflict()
    if (done) list.checks[key] = { user: req.actor.id, time: new Date().toISOString() }
    else delete list.checks[key]
    await save(db, clinicId, list)
    await audit(
      db,
      req.ctx,
      (item.moment === 'open' ? 'Ouverture' : 'Fermeture') +
        (done ? ' · vérification effectuée' : ' · vérification décochée'),
    )
    return list
  })
  res.json(result)
})
routineRouter.put('/routine', async (req, res) => {
  requireOwner(req)
  const { items, version } = templateSchema.parse(req.body)
  const { clinicId } = req.ctx
  const result = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const list = await read(db, clinicId, today())
    if (list.version !== version) throw conflict()
    const checks: RoutineDay['checks'] = {}
    for (const entry of items) {
      if (
        list.checks[entry.key] &&
        list.items.some(
          (i) =>
            i.key === entry.key &&
            i.label === entry.label &&
            i.moment === entry.moment &&
            i.target === entry.target,
        )
      )
        checks[entry.key] = list.checks[entry.key]
    }
    const updated = { day: list.day, items, checks, version: version + 1 }
    await db.query(
      `INSERT INTO routine_templates(clinic_id,items,version) VALUES($1,$2,$3)
      ON CONFLICT(clinic_id) DO UPDATE SET items=excluded.items,version=excluded.version`,
      [clinicId, JSON.stringify(items), updated.version],
    )
    await save(db, clinicId, updated)
    await audit(db, req.ctx, 'Liste d’ouverture et de fermeture personnalisée')
    return updated
  })
  res.json(result)
})
