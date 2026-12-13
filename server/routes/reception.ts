import { randomBytes } from 'node:crypto'
import { json, Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { callSeconds } from '../../shared/reception.ts'
import { familyViewSchema } from '../../shared/family.ts'
import { idSchema, versionSchema } from '../../shared/models.ts'
import { today } from '../../shared/dates.ts'
import { pool, transaction } from '../db.ts'
import { audit, conflict, HttpError } from '../http.ts'
import { assertChairReady, scheduleLock } from './planning.ts'
import { digest } from './familyGrant.ts'

export const receptionRouter = Router({ mergeParams: true })
export const receptionPublic = Router()
receptionRouter.get('/screen', async (req, res) => {
  const { rows } = await pool.query(
    'SELECT id,expires_at AS "expiresAt" FROM reception_screens WHERE clinic_id=$1 AND expires_at>now()',
    [req.ctx.clinicId],
  )
  res.json({ screen: rows[0] ?? null })
})
receptionRouter.post('/screen', async (req, res) => {
  const { previous } = z.object({ previous: idSchema.nullable() }).strict().parse(req.body)
  const key = randomBytes(32).toString('base64url')
  const screen = await transaction(async (db) => {
    const { clinicId } = req.ctx
    await scheduleLock(db, clinicId)
    const { rows } = await db.query(
      `INSERT INTO reception_screens(clinic_id,digest,expires_at)
    VALUES($1,$2,LEAST(now()+interval '12 hours',$3::timestamptz))
    ON CONFLICT(clinic_id) DO UPDATE SET id=gen_random_uuid(),digest=excluded.digest,expires_at=excluded.expires_at
    WHERE reception_screens.expires_at<=now() OR reception_screens.id=$4
    RETURNING id,expires_at AS "expiresAt"`,
      [clinicId, digest(key), req.actor.demoUntil ?? null, previous],
    )
    if (!rows[0]) throw conflict()
    await audit(db, req.ctx, 'Écran de salle d’attente activé')
    return rows[0]
  })
  res.status(201).json({ ...screen, key })
})
receptionRouter.delete('/screen/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  await transaction(async (db) => {
    await scheduleLock(db, req.ctx.clinicId)
    const r = await db.query('DELETE FROM reception_screens WHERE clinic_id=$1 AND id=$2', [
      req.ctx.clinicId,
      id,
    ])
    if (!r.rowCount) throw conflict()
    await audit(db, req.ctx, 'Écran de salle d’attente déconnecté')
  })
  res.status(204).end()
})
receptionRouter.post('/visits/:id/call', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { version, active } = z
    .object({ version: versionSchema, active: z.boolean() })
    .strict()
    .parse(req.body)
  const { clinicId } = req.ctx
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    if (active) await assertChairReady(db, clinicId, id)
    const { rows } = await db.query(
      `UPDATE visits SET called_at=CASE WHEN $5 THEN now() END,version=version+1,updated_at=now()
      WHERE clinic_id=$1 AND id=$2 AND version=$3 AND day=$4 AND status='waiting' AND ticket IS NOT NULL
      RETURNING patient_id`,
      [clinicId, id, version, today(), active],
    )
    if (!rows[0]) throw conflict()
    await audit(
      db,
      req.ctx,
      active ? 'Numéro appelé en salle d’attente' : 'Appel en salle d’attente retiré',
      rows[0].patient_id,
    )
  })
  res.json({ ok: true })
})
receptionPublic.post(
  '/view',
  rateLimit({ windowMs: 60000, limit: 160, standardHeaders: 'draft-8', legacyHeaders: false }),
  json({ limit: '1kb' }),
  async (req, res) => {
    const { key } = familyViewSchema.parse(req.body)
    // Return only anonymous calls. Do not query or expose patient identities or the rest of the queue.
    const { rows } = await pool.query(
      `SELECT v.ticket,v.chair,v.called_at AS "calledAt"
    FROM reception_screens s LEFT JOIN visits v ON v.clinic_id=s.clinic_id AND v.day=$2 AND v.status='waiting'
    AND v.called_at > now()-$3*interval '1 second' AND v.ticket IS NOT NULL
    WHERE s.digest=$1 AND s.expires_at>now() ORDER BY v.called_at DESC`,
      [digest(key), today(), callSeconds],
    )
    if (!rows.length) throw new HttpError(410, 'Écran déconnecté. Demandez un nouveau lien à l’accueil.')
    res.json({ calls: rows.filter((r) => r.ticket) })
  },
)
