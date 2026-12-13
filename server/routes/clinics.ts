import { insertExamples } from './examples.ts'
import { today } from '../../shared/dates.ts'
import { HttpError } from '../http.ts'
import { Router } from 'express'
import { z } from 'zod'
import { pool, transaction } from '../db.ts'
import { audit, conflict, requireOwner } from '../http.ts'
import { mailAvailable } from '../mail.ts'
import { clinicSettingsSchema, versionSchema } from '../../shared/models.ts'

export const accountRouter = Router()
accountRouter.get('/me', async (req, res) => {
  const user = req.actor
  const clinics = await transaction(async (db) => {
    const created = await db.query(
      `INSERT INTO clinics (owner_id,name) VALUES ($1,$2)
      ON CONFLICT(owner_id) DO NOTHING RETURNING id`,
      [user.id, user.demoUntil ? 'Cabinet Azur' : 'Cabinet de ' + user.name.slice(0, 85)],
    )
    if (created.rowCount) {
      await db.query("INSERT INTO clinic_members (clinic_id,user_id,role) VALUES ($1,$2,'owner')", [
        created.rows[0].id,
        user.id,
      ])
      if (user.demoUntil) await insertExamples(db, { user, role: 'owner', clinicId: created.rows[0].id })
    }
    return (
      await db.query(
        `SELECT c.id,c.name,m.role FROM clinic_members m JOIN clinics c ON c.id=m.clinic_id
      WHERE m.user_id=$1 ORDER BY (role='owner') DESC, m.joined_at`,
        [user.id],
      )
    ).rows
  })
  res.json({ user, clinics, mailAvailable: !user.demoUntil && mailAvailable })
})

export const clinicRouter = Router({ mergeParams: true })
clinicRouter.get('/', async (req, res) => {
  const id = req.ctx.clinicId
  const [detail, members] = await Promise.all([
    pool.query('SELECT name,version,settings FROM clinics WHERE id=$1', [id]),
    pool.query(
      `SELECT u.id,u.name, CASE WHEN u."isAnonymous" THEN '' ELSE u.email END AS email,m.role FROM clinic_members m JOIN "user" u ON u.id=m.user_id
      WHERE clinic_id=$1 ORDER BY joined_at`,
      [id],
    ),
  ])
  const { name, version, settings } = detail.rows[0]
  res.json({
    id,
    name,
    version,
    settings: clinicSettingsSchema.parse(settings),
    role: req.ctx.role,
    members: members.rows,
  })
})
clinicRouter.patch('/', async (req, res) => {
  requireOwner(req)
  const { name, version, settings } = z
    .object({
      name: z.string().trim().min(1).max(100),
      version: versionSchema,
      settings: clinicSettingsSchema,
    })
    .parse(req.body)
  await transaction(async (db) => {
    const update = await db.query(
      'UPDATE clinics SET name=$1,settings=$2,version=version+1 WHERE id=$3 AND version=$4',
      [name, settings, req.ctx.clinicId, version],
    )
    if (!update.rowCount) throw conflict()
    const chairsInUse = await db.query(
      "SELECT id FROM visits WHERE clinic_id=$1 AND chair>$2 AND day>=$3 AND status NOT IN ('missed','cancelled','done') LIMIT 1",
      [req.ctx.clinicId, settings.chairs, today()],
    )
    if (chairsInUse.rowCount)
      throw new HttpError(
        409,
        'Un fauteuil à retirer a encore des rendez-vous. Déplacez-les avant de réduire le nombre de fauteuils.',
      )
    await audit(db, req.ctx, 'Paramètres du cabinet modifiés')
  })
  res.json({ ok: true })
})
clinicRouter.get('/activity', async (req, res) => {
  requireOwner(req)
  const { rows } = await pool.query(
    `SELECT e.id,e.action,e.created_at AS "createdAt",u.name AS actor,e.patient_id AS "patientId"
    FROM events e LEFT JOIN "user" u ON u.id=e.actor_id WHERE clinic_id=$1 ORDER BY e.id DESC LIMIT 100`,
    [req.ctx.clinicId],
  )
  res.json(rows)
})
