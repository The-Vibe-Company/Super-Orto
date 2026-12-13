import {
  builtIn,
  catalogueSchema,
  reasonSchema,
  reasons,
  updateCatalogue,
} from '../../shared/reasons.ts'
import { insertExamples } from './examples.ts'
import { today } from '../../shared/dates.ts'
import { HttpError } from '../http.ts'
import { Router } from 'express'
import { z } from 'zod'
import { pool, transaction } from '../db.ts'
import { audit, conflict, requireOwner } from '../http.ts'
import { mailAvailable } from '../mail.ts'
import { replaceSchedule, staffHoursSchema } from '../../shared/hours.ts'
import { attachStaff, withStaff, verifyHours, preserveSchema, changesText } from '../hours.ts'
import { clinicSettingsSchema, versionSchema } from '../../shared/models.ts'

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
      `SELECT u.id,u.name, CASE WHEN u."isAnonymous" THEN '' ELSE u.email END AS email,m.role,m.schedule FROM clinic_members m JOIN "user" u ON u.id=m.user_id
      WHERE clinic_id=$1 ORDER BY joined_at`,
      [id],
    ),
  ])
  const { name, version, settings } = detail.rows[0]
  res.json({
    id,
    name,
    version,
    settings: attachStaff(clinicSettingsSchema.parse(settings), members.rows),
    role: req.ctx.role,
    members: members.rows.map(({ schedule: _, ...member }) => member),
  })
})
clinicRouter.patch('/', async (req, res) => {
  requireOwner(req)
  const { name, version, settings, preserve } = z
    .object({
      name: z.string().trim().min(1).max(100),
      version: versionSchema,
      settings: clinicSettingsSchema,
      preserve: preserveSchema,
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
    // Generic edits (including an older open browser tab) cannot replace the
    // catalogue. A motif edit checks the exact revision and keeps labels stable.
    settings.motifs = previous.motifs
    const timing = (s: typeof previous) =>
      JSON.stringify(s.week ?? [s.workdays, s.open, s.close, s.lunch])
    if (timing(previous) !== timing(settings)) {
      const before = await withStaff(db, req.ctx.clinicId, previous)
      const n = await verifyHours(
        db,
        req.ctx.clinicId,
        before,
        { ...settings, staff: before.staff },
        preserve,
      )
      await audit(db, req.ctx, 'Horaires du cabinet modifiés' + changesText(n))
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
clinicRouter.put('/motifs', async (req, res) => {
  requireOwner(req)
  const { version, create, motif } = z
    .object({
      version: versionSchema,
      create: z.boolean(),
      motif: reasonSchema,
    })
    .strict()
    .parse(req.body)
  const { clinicId } = req.ctx
  await transaction(async (db) => {
    const current = (
      await db.query('SELECT settings FROM clinics WHERE id=$1 AND version=$2 FOR UPDATE', [
        clinicId,
        version,
      ])
    ).rows[0]
    if (!current) throw conflict()
    const prefs = clinicSettingsSchema.parse(current.settings)
    const previous = reasons(prefs).find((r) => r.name === motif.name)
    if (create && (previous || motif.hidden || builtIn(motif.name)))
      throw new HttpError(422, 'Choisissez un nouveau nom, différent des motifs actifs et archivés.')
    if (!create && !previous) throw conflict()
    const motifs = catalogueSchema.parse(updateCatalogue(prefs, motif))
    await db.query(
      "UPDATE clinics SET settings=jsonb_set(settings,'{motifs}',$1::jsonb),version=version+1 WHERE id=$2",
      [JSON.stringify(motifs), clinicId],
    )
    await audit(
      db,
      req.ctx,
      create
        ? 'Motif de rendez-vous ajouté'
        : previous?.hidden !== motif.hidden
          ? motif.hidden
            ? 'Motif de rendez-vous archivé'
            : 'Motif de rendez-vous réactivé'
          : 'Motif de rendez-vous modifié',
    )
  })
  res.json({ ok: true })
})
clinicRouter.put('/work-schedules', async (req, res) => {
  requireOwner(req)
  const { version, userId, schedule, preserve } = z
    .object({
      version: versionSchema,
      userId: z.string().min(1).max(128),
      schedule: staffHoursSchema,
      preserve: preserveSchema,
    })
    .strict()
    .parse(req.body)
  const { clinicId } = req.ctx
  await transaction(async (db) => {
    const {
      rows: [current],
    } = await db.query('SELECT settings FROM clinics WHERE id=$1 AND version=$2 FOR UPDATE', [
      clinicId,
      version,
    ])
    if (!current) throw conflict()
    const member = await db.query(
      'SELECT user_id FROM clinic_members WHERE clinic_id=$1 AND user_id=$2 FOR UPDATE',
      [clinicId, userId],
    )
    if (!member.rowCount) throw conflict()
    const before = await withStaff(db, clinicId, clinicSettingsSchema.parse(current.settings))
    const after = replaceSchedule(before, { userId, ...schedule })
    const n = await verifyHours(db, clinicId, before, after, preserve, userId)
    await db.query('UPDATE clinic_members SET schedule=$3 WHERE clinic_id=$1 AND user_id=$2', [
      clinicId,
      userId,
      schedule.week || schedule.absences.length ? schedule : null,
    ])
    await db.query('UPDATE clinics SET version=version+1 WHERE id=$1', [clinicId])
    await audit(db, req.ctx, 'Présences de l’équipe modifiées' + changesText(n))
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
