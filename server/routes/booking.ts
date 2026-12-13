import { withStaff } from '../hours.ts'
import { randomBytes } from 'node:crypto'
import { Router, json } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import { pool, transaction } from '../db.ts'
import { absent, audit, conflict, HttpError, requireOwner } from '../http.ts'
import { at, today } from '../../shared/dates.ts'
import { clinicSettingsSchema, profileSchema, idSchema } from '../../shared/models.ts'
import { familyKey } from '../../shared/family.ts'
import { visitSchema, inOpeningHours, currentMinute } from '../../shared/planning.ts'
import {
  bookingSchema,
  publicationSchema,
  decisionSchema,
  effectiveState,
  offeredSlots,
  portalSchema,
  type BookingRequest,
  type BookingReceipt,
  type PublicDesk,
} from '../../shared/booking.ts'
import { activePatient, insertPatient } from './patients.ts'
import { insertVisit, member, calendarLock, scheduleLock } from './planning.ts'
import { doctorTimes, type Timed } from '../../shared/passages.ts'
import { digest } from './familyGrant.ts'

export const bookingPublic = Router()
export const bookingRouter = Router({ mergeParams: true })
const unavailable = () =>
  new HttpError(410, 'Cette page est indisponible. Demandez un nouveau lien au cabinet.')
const lost = () => new HttpError(409, 'Ce créneau n’est plus disponible. Choisissez un autre horaire.')
const pageFields = 'slug,published,settings,version,expires_at AS "expiresAt"'
const summary = `b.id,to_char(b.day,'YYYY-MM-DD') AS day,b.minute,b.length,b.state,b.applicant,b.practitioner_id AS "practitionerId",b.chair,
  b.submitted_at AS "submittedAt",b.visit_id AS "visitId",b.patient_id AS "patientId",b.version`
const active = '(p.expires_at IS NULL OR p.expires_at>clock_timestamp())'
export async function waitingOnline(clinicId: string) {
  const {
    rows: [result],
  } = await pool.query(
    `SELECT count(*)::int AS count FROM booking_requests WHERE clinic_id=$1 AND state='pending' AND (day>$2 OR (day=$2 AND minute>$3))`,
    [clinicId, today(), currentMinute()],
  )
  return result.count as number
}
bookingRouter.get('/booking', async (req, res) => {
  const values = [req.ctx.clinicId]
  const [page, requests] = await Promise.all([
    pool.query('SELECT ' + pageFields + ' FROM booking_pages WHERE clinic_id=$1', values),
    pool.query<BookingRequest>(
      `SELECT ${summary} FROM booking_requests b
       WHERE b.clinic_id=$1 ORDER BY b.day,b.minute,b.submitted_at`,
      values,
    ),
  ])
  res.json({
    page: page.rows[0] || null,
    requests: requests.rows.map((r) => ({ ...r, state: effectiveState(r) })),
  })
})

bookingRouter.put('/booking', async (req, res) => {
  requireOwner(req)
  const { version, settings, published, renew } = publicationSchema.parse(req.body)
  const { clinicId } = req.ctx
  const result = await transaction(async (db) => {
    const calendar = await calendarLock(db, clinicId)
    if (published) {
      await member(db, clinicId, settings.practitionerId, true)
      if (!offeredSlots(settings, calendar, []).length)
        throw new HttpError(
          422,
          'Aucun créneau ne correspond à ces paramètres. Vérifiez le fauteuil, les jours et les heures d’ouverture.',
        )
    }
    const {
      rows: [updated],
    } =
      version === 0
        ? await db.query(
            `INSERT INTO booking_pages(clinic_id,settings,published,expires_at) VALUES($1,$2,$3,$4)
      ON CONFLICT(clinic_id) DO NOTHING RETURNING ${pageFields}`,
            [clinicId, settings, published, req.actor.demoUntil ?? null],
          )
        : await db.query(
            `UPDATE booking_pages SET settings=$3,published=$4,version=version+1,updated_at=now(),
        slug=CASE WHEN $5 THEN gen_random_uuid() ELSE slug END
        WHERE clinic_id=$1 AND version=$2 RETURNING ${pageFields}`,
            [clinicId, version, settings, published, renew],
          )
    if (!updated) throw conflict()
    await audit(
      db,
      req.ctx,
      published ? 'Prise de rendez-vous en ligne activée ou modifiée' : 'Page de rendez-vous désactivée',
    )
    return updated
  })
  res.json(result)
})
bookingRouter.patch('/booking/:id', async (req, res) => {
  const { clinicId } = req.ctx
  const id = idSchema.parse(req.params.id)
  const input = decisionSchema.parse(req.body)
  const result = await transaction(async (db) => {
    const settings = await calendarLock(db, clinicId)
    const {
      rows: [b],
    } = await db.query<BookingRequest>(
      `SELECT ${summary} FROM booking_requests b WHERE clinic_id=$1 AND id=$2 FOR UPDATE`,
      [clinicId, id],
    )
    if (!b) throw absent()
    if (b.version !== input.version || effectiveState(b) !== 'pending') throw conflict()
    if (input.action === 'decline') {
      await db.query(
        "UPDATE booking_requests SET state='declined',version=version+1,decided_at=now() WHERE clinic_id=$1 AND id=$2",
        [clinicId, id],
      )
      await audit(db, req.ctx, 'Première visite en ligne non retenue')
      return { ok: true }
    }
    await member(db, clinicId, input.practitionerId, true)
    let patientId = input.patientId
    if (patientId) await activePatient(db, clinicId, patientId)
    else {
      const p = await insertPatient(db, clinicId, profileSchema.parse(b.applicant))
      patientId = p.id
      await audit(db, req.ctx, 'Dossier créé depuis une demande de première visite', patientId)
    }
    const slot = visitSchema.parse({
      kind: 'Premier bilan',
      patientId,
      practitionerId: input.practitionerId,
      day: b.day,
      minute: b.minute,
      length: b.length,
      chair: input.chair,
      remark: 'Première visite demandée en ligne',
    })
    if (slot.chair > settings.chairs || !inOpeningHours(slot, settings))
      throw new HttpError(409, 'Ce créneau est désormais en dehors des disponibilités du cabinet.')
    const visit = await insertVisit(db, clinicId, slot, 'confirmed')
    await db.query(
      `UPDATE booking_requests SET state='approved',patient_id=$3,visit_id=$4,version=version+1,decided_at=now() WHERE clinic_id=$1 AND id=$2`,
      [clinicId, id, patientId, visit.id],
    )
    await audit(
      db,
      req.ctx,
      'Première visite confirmée depuis la prise de rendez-vous en ligne',
      patientId,
    )
    return { patientId, visitId: visit.id }
  })
  res.json(result)
})
bookingRouter.delete('/booking/:id', async (req, res) => {
  requireOwner(req)
  const id = idSchema.parse(req.params.id)
  const { clinicId } = req.ctx
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const { rowCount } = await db.query(
      `DELETE FROM booking_requests WHERE clinic_id=$1 AND id=$2 AND version=$3 AND (state<>'pending' OR day<$4 OR(day=$4 AND minute<=$5))`,
      [clinicId, id, z.number().positive().int().parse(req.body?.version), today(), currentMinute()],
    )
    if (!rowCount) throw conflict()
    await audit(db, req.ctx, 'Demande de première visite supprimée')
  })
  res.json({ ok: true })
})

async function available(db: PoolClient, slug: string, lock = false) {
  if (lock) {
    const {
      rows: [record],
    } = await db.query('SELECT clinic_id FROM booking_pages WHERE slug=$1 AND published', [slug])
    if (!record) throw unavailable()
    await scheduleLock(db, record.clinic_id)
  }
  const {
    rows: [row],
  } = await db.query(
    `SELECT c.id,c.settings AS calendar,p.settings,p.version
    FROM booking_pages p JOIN clinics c ON c.id=p.clinic_id
    JOIN clinic_members m ON m.clinic_id=c.id AND m.user_id=p.settings->>'practitionerId' AND m.role<>'assistant'
    WHERE p.slug=$1 AND p.published AND ${active}`,
    [slug],
  )
  if (!row) throw unavailable()
  const config = portalSchema.parse(row.settings)
  const calendar = await withStaff(db, row.id, clinicSettingsSchema.parse(row.calendar))
  const first = today()
  const { rows: busy } = await db.query<Timed & { day: string }>(
    `SELECT to_char(day,'YYYY-MM-DD') AS day,minute,length,CASE WHEN chair=$5 THEN NULL ELSE passages END AS passages FROM visits
    WHERE clinic_id=$1 AND day BETWEEN $2 AND $3 AND (practitioner_id=$4 OR chair=$5) AND status NOT IN ('cancelled','missed')
    UNION ALL SELECT to_char(day,'YYYY-MM-DD'),minute,length,NULL::jsonb FROM booking_requests
    WHERE clinic_id=$1 AND day BETWEEN $2 AND $3 AND state='pending'`,
    [
      row.id,
      first,
      at(first).plus({ days: config.horizon }).toISODate(),
      config.practitionerId,
      config.chair,
    ],
  )
  const publicInfo: PublicDesk = {
    label: config.label,
    place: config.place,
    introduction: config.introduction,
    cover: config.cover,
    length: config.length,
    version: row.version,
    // The prospective first visit reserves the full slot. Never expose a
    // chair, a name or the internal distribution of practitioner time.
    slots: offeredSlots(
      config,
      calendar,
      busy.flatMap((v) =>
        doctorTimes(v).map(({ start, end }) => ({ day: v.day, minute: start, length: end - start })),
      ),
      first,
    ),
  }
  return { clinicId: row.id, config, publicInfo }
}

const limit = (max: number) =>
  rateLimit({
    windowMs: 60_000,
    limit: max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Patientez quelques instants.' },
  })
bookingPublic.use(limit(100), json({ limit: '5kb' }))
bookingPublic.get('/open/:slug', async (req, res) => {
  const slug = idSchema.parse(req.params.slug)
  const result = await transaction((db) => available(db, slug))
  res.json(result.publicInfo)
})
bookingPublic.post('/open/:slug', limit(8), async (req, res) => {
  const slug = idSchema.parse(req.params.slug)
  const input = bookingSchema.parse(req.body)
  const key = randomBytes(32).toString('base64url')
  await transaction(async (db) => {
    const { clinicId, config, publicInfo } = await available(db, slug, true)
    if (
      input.version !== publicInfo.version ||
      !publicInfo.slots.some((s) => s.day === input.day && s.minute === input.minute)
    )
      throw lost()
    await db.query(
      `INSERT INTO booking_requests(clinic_id,digest,applicant,day,minute,length,chair,practitioner_id)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        clinicId,
        digest(key),
        input.applicant,
        input.day,
        input.minute,
        config.length,
        config.chair,
        config.practitionerId,
      ],
    )
    await db.query(
      "INSERT INTO events(clinic_id,action) VALUES($1,'Demande de première visite reçue')",
      [clinicId],
    )
  })
  res.status(201).json({ key })
})
bookingPublic.post('/receipt', async (req, res) => {
  const key = familyKey.parse(req.body?.key)
  const {
    rows: [row],
  } = await pool.query<BookingReceipt>(
    `SELECT b.id,p.settings->>'label' AS label,p.settings->>'place' AS place,
    to_char(coalesce(v.day,b.day),'YYYY-MM-DD') AS day,coalesce(v.minute,b.minute) AS minute,coalesce(v.length,b.length) AS length,
    CASE WHEN b.state='approved' AND (v.id IS NULL OR v.status='cancelled') THEN 'cancelled' ELSE b.state END AS state
    FROM booking_requests b JOIN booking_pages p ON p.clinic_id=b.clinic_id
    LEFT JOIN visits v ON v.clinic_id=b.clinic_id AND v.id=b.visit_id AND v.patient_id=b.patient_id
    WHERE b.digest=$1 AND ${active}`,
    [digest(key)],
  )
  if (!row) throw unavailable()
  res.json({ ...row, state: effectiveState(row) })
})
bookingPublic.post('/withdraw', async (req, res) => {
  const key = familyKey.parse(req.body?.key)
  await transaction(async (db) => {
    const {
      rows: [updated],
    } = await db.query(
      `UPDATE booking_requests b SET state='withdrawn',decided_at=now(),version=b.version+1 FROM booking_pages p
      WHERE p.clinic_id=b.clinic_id AND b.digest=$1 AND b.state='pending' AND ${active}
      AND (day>$2 OR (day=$2 AND minute>$3)) RETURNING b.clinic_id`,
      [digest(key), today(), currentMinute()],
    )
    if (!updated) throw conflict()
    await db.query(
      "INSERT INTO events(clinic_id,action) VALUES($1,'Demande de première visite retirée')",
      [updated.clinic_id],
    )
  })
  res.json({ ok: true })
})
