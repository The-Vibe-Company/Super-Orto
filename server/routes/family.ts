import { lockedHousehold } from '../households.ts'
import { familyForms, waitingForms } from './forms.ts'
import { replyToColours, waitingColours } from './colours.ts'
import { acceptsColour } from '../../shared/colours.ts'
import { canArrive, callActive } from '../../shared/reception.ts'
import { waitingOnline } from './booking.ts'
import { digest, unavailable, grant, familyLog, type Grant } from './familyGrant.ts'
import { publicChoices } from './offers.ts'
import { randomBytes } from 'node:crypto'
import { Router, json } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import { pool, transaction } from '../db.ts'
import { audit, conflict, HttpError } from '../http.ts'
import { activePatient } from './patients.ts'
import { scheduleLock } from './planning.ts'
import { today } from '../../shared/dates.ts'
import { clinicSettingsSchema, idSchema, versionSchema } from '../../shared/models.ts'
import {
  familyActions,
  familyViewSchema,
  familyKey,
  familyConfirmSchema,
  familyRequestSchema,
  linkSchema,
  stillFuture,
  type FamilyRequest,
  type FamilyAppointment,
  type FamilyView,
} from '../../shared/family.ts'

export const familyRouter = Router({ mergeParams: true })
export const familyPublic = Router()
familyPublic.use(
  rateLimit({
    windowMs: 60_000,
    limit: 100,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Patientez quelques instants.' },
  }),
  json({ limit: '5kb' }),
)
const outdated = () =>
  new HttpError(409, 'Ce rendez-vous ou cette demande a changé. Actualisez votre espace.')
const requestFields = `r.id,r.visit_id AS "visitId",to_char(r.day,'YYYY-MM-DD') AS day,r.minute,r.kind,r.preference,
  coalesce(to_char(r.preferred_day,'YYYY-MM-DD'),'') AS "preferredDay",r.state,r.created_at AS "createdAt",r.answered_at AS "answeredAt"`
const visitFields = `v.id,to_char(v.day,'YYYY-MM-DD') AS day,v.minute,v.length,v.status,v.version`
async function familyVisit(
  db: PoolClient,
  l: Grant,
  id: string,
  version: number,
  ref: string | null = null,
  arriving = false,
) {
  const {
    rows: [v],
  } = await db.query<FamilyAppointment & { patientId: string }>(
    `SELECT ${visitFields},v.patient_id AS "patientId" FROM visits v
   JOIN family_members m ON v.clinic_id=m.clinic_id AND v.patient_id=m.patient_id
   JOIN patients p ON p.clinic_id=m.clinic_id AND p.id=m.patient_id
   WHERE v.clinic_id=$1 AND m.link_id=$2 AND v.id=$3 AND ($4::uuid IS NULL OR m.ref=$4) AND p.archived_at IS NULL
   AND v.status IN ('scheduled','confirmed') FOR UPDATE OF v,p`,
    [l.clinicId, l.id, id, ref],
  )
  if (!v || v.version !== version || (arriving ? !canArrive(v) : !stillFuture(v))) throw outdated()
  return v
}
familyRouter.get('/families/count', async (req, res) => {
  const { rows } = await pool.query(
    "SELECT count(*)::int AS count FROM family_requests WHERE clinic_id=$1 AND state='pending'",
    [req.ctx.clinicId],
  )
  const first = await waitingOnline(req.ctx.clinicId)
  const forms = await waitingForms(req.ctx)
  const colours = await waitingColours(req.ctx)
  res.json({ count: rows[0].count + first + forms + colours, first, forms, colours })
})
familyRouter.get('/families', async (req, res) => {
  const { clinicId } = req.ctx
  const [links, requests] = await Promise.all([
    pool.query(
      `SELECT l.id,l.household_id AS "householdId",l.created_by AS "createdBy",l.created_at AS "createdAt",l.expires_at AS "expiresAt",
     json_agg(json_build_object('id',p.id,'alias',m.alias) ORDER BY m.alias) AS patients
     FROM family_links l JOIN family_members m ON m.clinic_id=l.clinic_id AND m.link_id=l.id
     JOIN patients p ON p.clinic_id=m.clinic_id AND p.id=m.patient_id AND p.archived_at IS NULL
     WHERE l.clinic_id=$1 AND l.expires_at>now() AND l.revoked_at IS NULL GROUP BY l.id ORDER BY l.created_at DESC`,
      [clinicId],
    ),
    pool.query(
      `SELECT ${requestFields},r.link_id AS "linkId",r.patient_id AS "patientId",r.answered_by AS "answeredBy" FROM family_requests r
     WHERE r.clinic_id=$1 ORDER BY r.created_at DESC`,
      [clinicId],
    ),
  ])
  res.json({ links: links.rows, requests: requests.rows })
})
familyRouter.post('/families', async (req, res) => {
  const { patients, days, household } = linkSchema.parse(req.body)
  const { clinicId } = req.ctx
  const key = randomBytes(32).toString('base64url')
  const result = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    if (household)
      await lockedHousehold(
        db,
        clinicId,
        household,
        patients.map((p) => p.id),
      )
    const {
      rows: [link],
    } = await db.query(
      `INSERT INTO family_links(clinic_id,digest,created_by,expires_at,household_id)
     VALUES($1,$2,$3,LEAST(now()+$4*interval '1 day',$5::timestamptz),$6) RETURNING id,household_id AS "householdId",created_by AS "createdBy",created_at AS "createdAt",expires_at AS "expiresAt"`,
      [clinicId, digest(key), req.actor.id, days, req.actor.demoUntil ?? null, household?.id ?? null],
    )
    for (const p of patients) {
      await activePatient(db, clinicId, p.id)
      await db.query(
        'INSERT INTO family_members(clinic_id,link_id,patient_id,alias) VALUES($1,$2,$3,$4)',
        [clinicId, link.id, p.id, p.alias],
      )
      await audit(
        db,
        req.ctx,
        req.actor.demoUntil
          ? 'Lien famille créé pour la durée de la démonstration'
          : 'Lien famille créé pour ' + days + (days === 1 ? ' jour' : ' jours'),
        p.id,
      )
    }
    return link
  })
  res.status(201).json({ ...result, patients, key })
})
familyRouter.delete('/families/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { clinicId } = req.ctx
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const update = await db.query(
      'UPDATE family_links SET revoked_at=now() WHERE id=$1 AND clinic_id=$2 AND revoked_at IS NULL',
      [id, clinicId],
    )
    if (!update.rowCount) throw conflict()
    const { rows } = await db.query(
      'SELECT patient_id FROM family_members WHERE clinic_id=$1 AND link_id=$2',
      [clinicId, id],
    )
    for (const row of rows) await audit(db, req.ctx, 'Accès famille désactivé', row.patient_id)
  })
  res.json({ ok: true })
})
familyRouter.patch('/family-requests/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { action, version } = z
    .object({ action: z.enum(['cancel', 'called', 'decline']), version: versionSchema.optional() })
    .strict()
    .parse(req.body)
  const { clinicId } = req.ctx
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const {
      rows: [r],
    } = await db.query<FamilyRequest>(
      `SELECT ${requestFields},r.patient_id AS "patientId" FROM family_requests r
     WHERE r.clinic_id=$1 AND r.id=$2 AND state='pending' FOR UPDATE`,
      [clinicId, id],
    )
    if (!r) throw conflict()
    if ((action === 'cancel' && r.kind !== 'cancel') || (action === 'called' && r.kind !== 'call'))
      throw conflict()
    if (action === 'cancel') {
      const event = await db.query(
        `UPDATE visits SET status='cancelled',version=version+1,updated_at=now() WHERE clinic_id=$1 AND patient_id=$2 AND id=$3
       AND status IN ('scheduled','confirmed') AND day=$4 AND minute=$5 AND version=$6`,
        [clinicId, r.patientId, r.visitId, r.day, r.minute, version],
      )
      if (!event.rowCount) throw conflict()
    }
    await db.query(
      'UPDATE family_requests SET state=$3,answered_at=now(),answered_by=$4 WHERE clinic_id=$1 AND id=$2',
      [clinicId, id, action === 'decline' ? 'declined' : 'handled', req.actor.id],
    )
    await audit(
      db,
      req.ctx,
      'Demande famille · ' +
        (action === 'cancel'
          ? 'rendez-vous annulé'
          : action === 'called'
            ? 'rappel effectué'
            : 'demande refusée'),
      r.patientId,
    )
  })
  res.json({ ok: true })
})
familyPublic.post('/colours', replyToColours)
familyPublic.post('/view', async (req, res) => {
  const { key } = familyViewSchema.parse(req.body)
  const data = await transaction(async (db) => {
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
    const l = await grant(db, key, false)
    const { phone, address, allowCheckIn } = clinicSettingsSchema.parse(l.settings)
    const members = await db.query(
      `SELECT m.ref,m.alias FROM family_members m JOIN patients p ON p.clinic_id=m.clinic_id AND p.id=m.patient_id
     WHERE m.clinic_id=$1 AND m.link_id=$2 AND p.archived_at IS NULL ORDER BY m.alias`,
      [l.clinicId, l.id],
    )
    if (!members.rowCount) throw unavailable()
    const appointments = await db.query(
      `SELECT ${visitFields},m.ref,v.ticket,v.chair,v.called_at,
      CASE WHEN w.id IS NOT NULL THEN json_build_object('id',w.id,'version',w.version,'style',w.style,'reviewed',w.reviewed_at IS NOT NULL) END AS choice,
      (v.status='scheduled' AND last.action='portal' AND last.link_id=$2 AND last.source_version=v.version
        AND last.rule_version=coalesce(rule.version,0) AND NOT coalesce(rule.paused,false)
        AND NOT EXISTS(SELECT 1 FROM family_requests req WHERE req.clinic_id=v.clinic_id AND req.visit_id=v.id AND req.state='pending')) AS prompt
     FROM visits v
     JOIN family_members m ON m.clinic_id=v.clinic_id AND m.patient_id=v.patient_id
     LEFT JOIN colour_wishes w ON w.clinic_id=v.clinic_id AND w.visit_id=v.id AND w.link_id=m.link_id
       AND w.patient_id=v.patient_id AND w.ended_at IS NULL AND w.day=v.day AND w.minute=v.minute
     LEFT JOIN reminder_rules rule ON rule.clinic_id=v.clinic_id AND rule.patient_id=v.patient_id
     LEFT JOIN LATERAL (SELECT action,link_id,source_version,rule_version FROM reminder_events
       WHERE clinic_id=v.clinic_id AND patient_id=v.patient_id AND visit_id=v.id ORDER BY seq DESC LIMIT 1) last ON true
     WHERE v.clinic_id=$1 AND m.link_id=$2 AND v.day>=$3 AND v.status IN ('scheduled','confirmed','waiting') ORDER BY v.day,v.minute`,
      [l.clinicId, l.id, today()],
    )
    const requests = await db.query(
      `SELECT ${requestFields},m.ref FROM family_requests r
     JOIN family_members m ON m.clinic_id=r.clinic_id AND m.patient_id=r.patient_id AND m.link_id=r.link_id
     WHERE r.clinic_id=$1 AND m.link_id=$2 ORDER BY r.created_at DESC`,
      [l.clinicId, l.id],
    )
    const patients = members.rows.map(({ ref, alias }) => ({
      ref,
      alias,
      visits: appointments.rows
        .filter(
          (v) =>
            v.ref === ref &&
            (v.status === 'waiting'
              ? v.day === today() && v.ticket
              : stillFuture(v) || (allowCheckIn && canArrive(v))),
        )
        .map(({ ref: _ref, chair, called_at, ticket, prompt, choice, ...appointment }) => {
          const v =
            choice && acceptsColour(appointment) ? { ...appointment, palette: choice } : appointment
          return v.status === 'waiting'
            ? { ...v, ticket, ...(callActive(called_at) ? { calledTo: chair } : {}) }
            : {
                ...v,
                ...(prompt && stillFuture(v) ? { requested: true } : {}),
                ...(allowCheckIn && canArrive(v) ? { canArrive: true } : {}),
              }
        }),
      requests: requests.rows.filter((r) => r.ref === ref).map(({ ref: _ref, ...r }) => r),
    }))
    const offers = await publicChoices(db, l)
    return {
      clinic: { name: l.name, phone, address },
      expiresAt: l.expiresAt,
      forms: await familyForms(db, l),
      patients,
      offers,
    } as FamilyView
  })
  res.json(data)
})
familyPublic.post('/arrive', async (req, res) => {
  const { key, id, version } = familyConfirmSchema.parse(req.body)
  await transaction(async (db) => {
    const l = await grant(db, key)
    if (!clinicSettingsSchema.parse(l.settings).allowCheckIn) throw outdated()
    const v = await familyVisit(db, l, id, version, null, true)
    const updated = await db.query(
      `UPDATE visits SET status='waiting',arrived_at=now(),family_arrival=true,version=version+1,updated_at=now()
    WHERE clinic_id=$1 AND id=$2 AND NOT EXISTS (SELECT id FROM family_requests WHERE clinic_id=$1 AND visit_id=$2 AND state='pending')`,
      [l.clinicId, id],
    )
    if (!updated.rowCount) throw outdated()
    await familyLog(db, l.clinicId, v.patientId, 'arrivée signalée')
  })
  res.json({ ok: true })
})
familyPublic.post('/confirm', async (req, res) => {
  const { key, id, version } = familyConfirmSchema.parse(req.body)
  await transaction(async (db) => {
    const l = await grant(db, key)
    const v = await familyVisit(db, l, id, version)
    if (v.status !== 'scheduled') throw outdated()
    const update = await db.query(
      `UPDATE visits SET status='confirmed',version=version+1,updated_at=now()
    WHERE clinic_id=$1 AND id=$2 AND NOT EXISTS (SELECT id FROM family_requests WHERE clinic_id=$1 AND visit_id=$2 AND state='pending')`,
      [l.clinicId, id],
    )
    if (!update.rowCount) throw outdated()
    await familyLog(db, l.clinicId, v.patientId, 'rendez-vous confirmé')
  })
  res.json({ ok: true })
})
familyPublic.post('/request', async (req, res) => {
  const { key, ref, visitId, kind, preference, preferredDay, version } = familyRequestSchema.parse(
    req.body,
  )
  await transaction(async (db) => {
    const l = await grant(db, key)
    const {
      rows: [member],
    } = await db.query(
      `SELECT m.patient_id FROM family_members m JOIN patients p ON p.id=m.patient_id AND p.clinic_id=m.clinic_id
     WHERE m.clinic_id=$1 AND m.link_id=$2 AND m.ref=$3 AND p.archived_at IS NULL FOR UPDATE OF p`,
      [l.clinicId, l.id, ref],
    )
    if (!member) throw unavailable()
    const v = visitId ? await familyVisit(db, l, visitId, version!, ref) : null
    const result = await db.query(
      `INSERT INTO family_requests(clinic_id,link_id,patient_id,visit_id,day,minute,kind,preference,preferred_day)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING`,
      [
        l.clinicId,
        l.id,
        member.patient_id,
        visitId,
        v?.day,
        v?.minute,
        kind,
        kind === 'cancel' ? 'any' : preference,
        kind === 'cancel' ? null : preferredDay || null,
      ],
    )
    if (!result.rowCount)
      throw new HttpError(409, 'Une demande est déjà en cours. Contactez le cabinet si besoin.')
    await familyLog(db, l.clinicId, member.patient_id, 'demande reçue · ' + familyActions[kind])
  })
  res.status(201).json({ ok: true })
})
familyPublic.post('/withdraw', async (req, res) => {
  const { key, id } = z.object({ key: familyKey, id: idSchema }).strict().parse(req.body)
  await transaction(async (db) => {
    const l = await grant(db, key)
    const result = await db.query(
      `UPDATE family_requests r SET state='withdrawn',answered_at=now() FROM family_members m
    WHERE r.clinic_id=$1 AND r.link_id=$2 AND r.id=$3 AND r.state='pending'
     AND m.clinic_id=r.clinic_id AND m.patient_id=r.patient_id AND m.link_id=r.link_id RETURNING r.patient_id`,
      [l.clinicId, l.id, id],
    )
    if (!result.rowCount) throw outdated()
    await familyLog(db, l.clinicId, result.rows[0].patient_id, 'demande retirée')
  })
  res.json({ ok: true })
})
