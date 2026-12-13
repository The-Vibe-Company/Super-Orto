import { Router } from 'express'
import { pool, transaction } from '../db.ts'
import { audit, HttpError, conflict } from '../http.ts'
import { claimMinutes, claimSchema, callSchema, outcomes } from '../../shared/calls.ts'
import { idSchema } from '../../shared/models.ts'
import { activePatient } from './patients.ts'
import { scheduleLock } from './planning.ts'
import { currentMinute } from '../../shared/planning.ts'
import { today } from '../../shared/dates.ts'
import type { PoolClient } from 'pg'

export const callsRouter = Router({ mergeParams: true })
const busy = () => new HttpError(409, 'Un autre membre de l’équipe prend déjà ce rappel en charge.')
const changed = () =>
  new HttpError(409, 'Un nouvel échange a été enregistré. Consultez le journal avant de continuer.')
async function lockPatient(
  db: PoolClient,
  clinicId: string,
  patientId: string,
  previous: string | null,
) {
  await scheduleLock(db, clinicId)
  await activePatient(db, clinicId, patientId)
  const {
    rows: [latest],
  } = await db.query(
    `SELECT id,to_char(resume_on,'YYYY-MM-DD') AS resume
   FROM contact_events WHERE clinic_id=$1 AND patient_id=$2 ORDER BY created_at DESC LIMIT 1`,
    [clinicId, patientId],
  )
  if ((latest?.id ?? null) !== previous) throw changed()
  return latest
}
callsRouter.get('/calls/active', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT patient_id AS "patientId",user_id AS "userId",expires_at AS "expiresAt"
    FROM contact_claims WHERE clinic_id=$1 AND expires_at>now()`,
    [req.ctx.clinicId],
  )
  res.json(rows)
})
callsRouter.get('/patients/:id/calls', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT c.id,c.patient_id AS "patientId",c.created_at AS "createdAt",u.name AS author,c.outcome,c.target,c.memo,to_char(c.resume_on,'YYYY-MM-DD') AS "resumeOn"
   FROM contact_events c LEFT JOIN "user" u ON u.id=c.author_id WHERE clinic_id=$1 AND patient_id=$2
   ORDER BY c.created_at DESC`,
    [req.ctx.clinicId, idSchema.parse(req.params.id)],
  )
  res.json(rows)
})
callsRouter.put('/patients/:id/calls/claim', async (req, res) => {
  const { clinicId } = req.ctx,
    patientId = idSchema.parse(req.params.id)
  const { previous } = claimSchema.parse(req.body)
  await transaction(async (db) => {
    await lockPatient(db, clinicId, patientId, previous)
    const claim = await db.query(
      `INSERT INTO contact_claims(clinic_id,patient_id,user_id,expires_at)
     VALUES($1,$2,$3,now()+$4*interval '1 minute') ON CONFLICT(clinic_id,patient_id)
     DO UPDATE SET user_id=EXCLUDED.user_id,expires_at=EXCLUDED.expires_at
      WHERE contact_claims.user_id=$3 OR contact_claims.expires_at<=now()`,
      [clinicId, patientId, req.actor.id, claimMinutes],
    )
    if (!claim.rowCount) throw busy()
    await audit(db, req.ctx, 'Rappel pris en charge', patientId)
  })
  res.json({ ok: true })
})
callsRouter.delete('/patients/:id/calls/claim', async (req, res) => {
  const { clinicId } = req.ctx,
    patientId = idSchema.parse(req.params.id)
  await transaction(async (db) => {
    const item = await db.query(
      'DELETE FROM contact_claims WHERE clinic_id=$1 AND patient_id=$2 AND user_id=$3',
      [clinicId, patientId, req.actor.id],
    )
    if (item.rowCount) await audit(db, req.ctx, 'Rappel rendu à l’équipe', patientId)
  })
  res.json({ ok: true })
})
callsRouter.post('/patients/:id/calls', async (req, res) => {
  const { clinicId } = req.ctx,
    patientId = idSchema.parse(req.params.id)
  const data = callSchema.parse(req.body)
  const result = await transaction(async (db) => {
    const latest = await lockPatient(db, clinicId, patientId, data.previous)
    const {
      rows: [current],
    } = await db.query(
      'SELECT user_id FROM contact_claims WHERE clinic_id=$1 AND patient_id=$2 AND expires_at>now() FOR UPDATE',
      [clinicId, patientId],
    )
    if (current && current.user_id !== req.actor.id) throw busy()
    if (data.outcome === 'resume' && (!latest?.resume || latest.resume <= today())) throw conflict()
    if (data.resumeOn) {
      const upcoming = await db.query(
        `SELECT 1 FROM visits WHERE clinic_id=$1 AND patient_id=$2 AND status NOT IN ('cancelled','missed','done')
       AND (day>$3 OR (day=$3 AND (status IN ('waiting','seated') OR minute+length > $4))) LIMIT 1`,
        [clinicId, patientId, today(), currentMinute()],
      )
      if (upcoming.rowCount)
        throw new HttpError(
          409,
          'Un rendez-vous est déjà prévu. Enregistrez l’appel sans reporter la relance.',
        )
    }
    const {
      rows: [created],
    } = await db.query(
      `INSERT INTO contact_events(clinic_id,patient_id,author_id,outcome,target,memo,resume_on,next_check,stage)
     SELECT $1,id,$3,$4,$5,$6,$7,coalesce(profile->>'nextCheck',''),profile->>'stage' FROM patients WHERE clinic_id=$1 AND id=$2 RETURNING id`,
      [clinicId, patientId, req.actor.id, data.outcome, data.target, data.memo, data.resumeOn],
    )
    await db.query('DELETE FROM contact_claims WHERE clinic_id=$1 AND patient_id=$2', [
      clinicId,
      patientId,
    ])
    await audit(db, req.ctx, 'Relances · ' + outcomes[data.outcome], patientId)
    return created
  })
  res.status(201).json(result)
})
