import { insertExamples } from './examples.ts'
import { today } from '../../shared/dates.ts'
import { HttpError } from '../http.ts'
import { Router } from 'express'
import { z } from 'zod'
import { pool, transaction } from '../db.ts'
import { audit, conflict, requireOwner } from '../http.ts'
import { mailAvailable } from '../mail.ts'
import { displacedBy, type ScheduledItem } from '../../shared/hours.ts'
import { clinicSettingsSchema, idSchema, versionSchema } from '../../shared/models.ts'

export const accountRouter = Router()
function deviceLabel(agent: string) {
  const browser = /Edg[AiOS]*\//i.test(agent)
    ? 'Edge'
    : /Firefox|FxiOS/i.test(agent)
      ? 'Firefox'
      : /Chrome|CriOS/i.test(agent)
        ? 'Chrome'
        : /Safari/i.test(agent)
          ? 'Safari'
          : 'Navigateur'
  const system = /iPad/i.test(agent)
    ? 'iPad'
    : /iPhone/i.test(agent)
      ? 'iPhone'
      : /Android/i.test(agent)
        ? 'Android'
        : /Windows/i.test(agent)
          ? 'Windows'
          : /Macintosh/i.test(agent)
            ? 'Mac'
            : /Linux/i.test(agent)
              ? 'Linux'
              : ''
  return {
    label: [browser, system].filter(Boolean).join(' · '),
    mobile: /iPad|iPhone|Android|mobile/i.test(agent),
  }
}
accountRouter.get('/me/devices', async (req, res) => {
  if (req.actor.demoUntil) throw new HttpError(403, 'Fonction indisponible en démonstration.')
  const { rows } = await pool.query(
    `SELECT id, "createdAt", "expiresAt", "userAgent", id=$2 AS current FROM session
       WHERE "userId"=$1 AND "expiresAt">now() ORDER BY current DESC, "createdAt" DESC`,
    [req.actor.id, req.sessionId],
  )
  res.json(rows.map(({ userAgent, ...info }) => ({ ...info, ...deviceLabel(userAgent || '') })))
})
accountRouter.delete('/me/devices/:id', async (req, res) => {
  if (req.actor.demoUntil) throw new HttpError(403, 'Fonction indisponible en démonstration.')
  const id = z.string().min(1).max(128).parse(req.params.id)
  if (id === req.sessionId)
    throw new HttpError(409, 'Utilisez le bouton de déconnexion pour quitter cet appareil.')
  await pool.query('DELETE FROM session WHERE id=$1 AND "userId"=$2 AND id<>$3', [
    id,
    req.actor.id,
    req.sessionId,
  ])
  res.json({ ok: true })
})
accountRouter.get('/me', async (req, res) => {
  const user = req.actor
  const clinics = await transaction(async (db) => {
    const created = await db.query(
      `INSERT INTO clinics (owner_id,name) VALUES ($1,$2)
      ON CONFLICT(owner_id) DO NOTHING RETURNING id`,
      [
        user.id,
        user.demoUntil
          ? 'Cabinet Azur'
          : /^(cabinet|centre|clinique)\b/i.test(user.name)
            ? user.name.slice(0, 100)
            : (/^([aeiouyhàéèêëîïôùû])/i.test(user.name) ? 'Cabinet d’' : 'Cabinet de ') +
              user.name.slice(0, 85),
      ],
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
  const { name, version, settings, preserve } = z
    .object({
      name: z.string().trim().min(1).max(100),
      version: versionSchema,
      settings: clinicSettingsSchema,
      preserve: z
        .array(z.object({ id: idSchema, version: versionSchema }).strict())
        .max(20000)
        .default([]),
    })
    .parse(req.body)
  await transaction(async (db) => {
    const {
      rows: [current],
    } = await db.query('SELECT settings FROM clinics WHERE id=$1 AND version=$2 FOR UPDATE', [
      req.ctx.clinicId,
      version,
    ])
    if (!current) throw conflict()
    const previous = clinicSettingsSchema.parse(current.settings)
    const timing = (s: typeof previous) =>
      JSON.stringify(s.week ?? [s.workdays, s.open, s.close, s.lunch])
    if (timing(previous) !== timing(settings)) {
      const day = today()
      const { rows } = await db.query<ScheduledItem>(
        `SELECT id,version,status,patient_id AS "patientId",practitioner_id AS "practitionerId",to_char(day,'YYYY-MM-DD') AS day,minute,length
        FROM visits WHERE clinic_id=$1 AND patient_id IS NOT NULL AND day>=$2 AND status IN ('scheduled','confirmed','waiting','seated') FOR SHARE`,
        [req.ctx.clinicId, day],
      )
      const affected = displacedBy(rows, previous, settings, day)
      const confirmed = new Map(preserve.map((item) => [item.id, item.version]))
      if (affected.length !== preserve.length || affected.some((v) => confirmed.get(v.id) !== v.version))
        throw new HttpError(
          409,
          'Des rendez-vous sont concernés par les nouveaux horaires. Actualisez le planning et vérifiez les créneaux avant de valider.',
        )
      await audit(
        db,
        req.ctx,
        'Horaires du cabinet modifiés' +
          (affected.length ? ' · ' + affected.length + ' rendez-vous conservé(s) hors horaires' : ''),
      )
    }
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
