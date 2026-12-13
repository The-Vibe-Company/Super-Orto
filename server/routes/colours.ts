import { Router, type RequestHandler } from 'express'
import { pool, transaction } from '../db.ts'
import { audit, conflict, HttpError, requirePractitioner, type Context } from '../http.ts'
import { scheduleLock } from './planning.ts'
import { grant, familyLog } from './familyGrant.ts'
import { activePatient } from './patients.ts'
import { today } from '../../shared/dates.ts'
import { idSchema } from '../../shared/models.ts'
import {
  acceptsColour,
  localColour,
  colourInviteSchema,
  colourReplySchema,
  colourReviewSchema,
  type ColourWish,
} from '../../shared/colours.ts'

export const coloursRouter = Router({ mergeParams: true })
export async function waitingColours(ctx: Context) {
  if (ctx.role === 'assistant') return 0
  const { rows } = await pool.query(
    `SELECT count(*)::int AS n FROM colour_wishes WHERE clinic_id=$1 AND day>=$2 AND ended_at IS NULL
      AND chosen_at IS NOT NULL AND reviewed_at IS NULL`,
    [ctx.clinicId, today()],
  )
  return rows[0].n as number
}
coloursRouter.get('/colours', async (req, res) => {
  requirePractitioner(req)
  const patient = idSchema.optional().parse(req.query.patient)
  const { rows } = await pool.query<ColourWish>(
    `SELECT w.id,w.patient_id AS "patientId",w.visit_id AS "visitId",w.link_id AS "linkId",
      to_char(w.day,'YYYY-MM-DD') AS day,w.minute,w.style,w.version,
      w.created_at AS "createdAt",w.chosen_at AS "chosenAt",w.reviewed_at AS "reviewedAt",
      w.ended_at AS "endedAt",l.expires_at AS "expiresAt",
      CASE WHEN w.ended_at IS NULL AND w.style IS NULL AND l.expires_at<=clock_timestamp()
        THEN 'expired' ELSE w.reason END AS reason
      FROM colour_wishes w
      LEFT JOIN family_links l ON l.clinic_id=w.clinic_id AND l.id=w.link_id
      WHERE w.clinic_id=$1 AND ($2::uuid IS NULL OR w.patient_id=$2)
      ORDER BY w.created_at DESC,w.id`,
    [req.ctx.clinicId, patient ?? null],
  )
  res.json(rows)
})
coloursRouter.post('/visits/:visitId/colours', async (req, res) => {
  requirePractitioner(req)
  const visitId = idSchema.parse(req.params.visitId)
  const body = colourInviteSchema.parse(req.body)
  const { clinicId } = req.ctx
  const { patientId } = body
  const result = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    await activePatient(db, clinicId, patientId)
    const {
      rows: [visit],
    } = await db.query(
      `SELECT to_char(day,'YYYY-MM-DD') AS day,minute,status FROM visits
      WHERE clinic_id=$1 AND id=$2 AND patient_id=$3 AND version=$4 FOR UPDATE`,
      [clinicId, visitId, patientId, body.visitVersion],
    )
    if (!visit || !localColour(visit)) throw conflict()
    if (body.action === 'ask') {
      if (!acceptsColour(visit))
        throw new HttpError(409, 'L’espace famille ne reçoit plus de choix pour cette séance.')
      const link = await db.query(
        `SELECT 1 FROM family_members m JOIN family_links l ON l.clinic_id=m.clinic_id AND l.id=m.link_id
        WHERE m.clinic_id=$1 AND m.patient_id=$2 AND m.link_id=$3 AND l.revoked_at IS NULL
          AND l.expires_at>clock_timestamp() FOR UPDATE OF l`,
        [clinicId, patientId, body.linkId],
      )
      if (!link.rowCount) throw new HttpError(409, 'Choisissez un lien famille actif pour ce dossier.')
    }
    // A natural expiry has no write trigger. Retire only unanswered requests.
    await db.query(
      `UPDATE colour_wishes w SET ended_at=clock_timestamp(),reason='expired',version=version+1
        FROM family_links l WHERE w.clinic_id=$1 AND w.visit_id=$2 AND w.ended_at IS NULL AND w.style IS NULL
          AND l.clinic_id=w.clinic_id AND l.id=w.link_id AND l.expires_at<=clock_timestamp()`,
      [clinicId, visitId],
    )
    const created = await db.query(
      `INSERT INTO colour_wishes(clinic_id,visit_id,patient_id,link_id,day,minute,style,author_id,
        chosen_at,reviewed_at,reviewer_id)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,CASE WHEN $7::text IS NOT NULL THEN now() END,
        CASE WHEN $7::text IS NOT NULL THEN now() END,CASE WHEN $7::text IS NOT NULL THEN $8::text END)
      ON CONFLICT(clinic_id,visit_id) WHERE ended_at IS NULL DO NOTHING RETURNING id`,
      [
        clinicId,
        visitId,
        patientId,
        body.action === 'ask' ? body.linkId : null,
        visit.day,
        visit.minute,
        body.action === 'keep' ? body.style : null,
        req.actor.id,
      ],
    )
    if (!created.rowCount)
      throw new HttpError(409, 'Une palette ou une invitation existe déjà pour ce rendez-vous.')
    await audit(
      db,
      req.ctx,
      body.action === 'ask'
        ? 'Atelier des couleurs proposé sur le lien famille'
        : 'Préférence de couleurs enregistrée au cabinet',
      patientId,
    )
    return created.rows[0]
  })
  res.status(201).json(result)
})
coloursRouter.patch('/colours/:id', async (req, res) => {
  requirePractitioner(req)
  const id = idSchema.parse(req.params.id)
  const { clinicId } = req.ctx
  const { action, version } = colourReviewSchema.parse(req.body)
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const {
      rows: [wish],
    } = await db.query(
      `UPDATE colour_wishes w SET
        reviewed_at=CASE WHEN $4='review' THEN clock_timestamp() ELSE reviewed_at END,
        reviewer_id=CASE WHEN $4='review' THEN $5::text ELSE reviewer_id END,
        ended_at=CASE WHEN $4='close' THEN clock_timestamp() END,
        reason=CASE WHEN $4='close' THEN 'removed' END,
        version=version+1
       WHERE w.clinic_id=$1 AND w.id=$2 AND w.version=$3 AND w.ended_at IS NULL AND w.day>=$6
        AND ($4='close' OR (w.reviewed_at IS NULL AND w.style IS NOT NULL))
        AND EXISTS(SELECT 1 FROM patients p WHERE p.clinic_id=w.clinic_id AND p.id=w.patient_id AND p.archived_at IS NULL)
       RETURNING w.patient_id`,
      [clinicId, id, version, action, req.actor.id, today()],
    )
    if (!wish) throw conflict()
    await audit(
      db,
      req.ctx,
      action === 'review' ? 'Préférence de couleurs consultée' : 'Atelier des couleurs classé',
      wish.patient_id,
    )
  })
  res.json({ ok: true })
})

// The invitation is bound to the exact link, appointment and participant.
// A family answer carries no member or patient identifier and no free text.
export const replyToColours: RequestHandler = async (req, res) => {
  const { key, id, version, style } = colourReplySchema.parse(req.body)
  await transaction(async (db) => {
    const link = await grant(db, key)
    const {
      rows: [wish],
    } = await db.query(
      `SELECT w.patient_id,w.style,v.status,to_char(v.day,'YYYY-MM-DD') AS day,v.minute
       FROM colour_wishes w JOIN visits v ON v.clinic_id=w.clinic_id AND v.id=w.visit_id
        AND v.patient_id=w.patient_id AND v.day=w.day AND v.minute=w.minute
       JOIN patients p ON p.clinic_id=w.clinic_id AND p.id=w.patient_id
       WHERE w.clinic_id=$1 AND w.link_id=$2 AND w.id=$3 AND w.version=$4
         AND p.archived_at IS NULL AND w.ended_at IS NULL AND w.reviewed_at IS NULL
       FOR UPDATE OF w,v,p`,
      [link.clinicId, link.id, id, version],
    )
    if (!wish || !acceptsColour(wish) || wish.style === style)
      throw new HttpError(409, 'Ce choix a changé ou a déjà été lu. Actualisez votre agenda.')
    await db.query(
      `UPDATE colour_wishes SET style=$3,version=version+1,
        chosen_at=CASE WHEN $3::text IS NOT NULL THEN clock_timestamp() END
       WHERE clinic_id=$1 AND id=$2`,
      [link.clinicId, id, style],
    )
    await familyLog(
      db,
      link.clinicId,
      wish.patient_id,
      style ? 'Préférence de couleurs transmise' : 'Préférence de couleurs retirée',
    )
  })
  res.json({ ok: true })
}
