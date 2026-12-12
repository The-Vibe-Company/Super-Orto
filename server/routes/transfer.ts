import { Router } from 'express'
import { z } from 'zod'
import { transaction } from '../db.ts'
import { requireOwner, audit, HttpError } from '../http.ts'
import { importSchema, patientIndex } from '../../shared/transfer.ts'
import { idSchema } from '../../shared/models.ts'
import { scheduleLock } from './planning.ts'

export const transferRouter = Router({ mergeParams: true })
transferRouter.post('/transfer/import', async (req, res) => {
  requireOwner(req)
  const { profiles } = importSchema.parse(req.body)
  const { clinicId } = req.ctx
  const created = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const existing = await db.query(
      `SELECT profile->>'firstName' AS "firstName",profile->>'lastName' AS "lastName",
      profile->>'birthDate' AS "birthDate" FROM patients WHERE clinic_id=$1 FOR SHARE`,
      [clinicId],
    )
    const check = patientIndex(existing.rows)
    if (!profiles.every((p) => check(p)))
      throw new HttpError(
        409,
        'Un dossier similaire existe déjà. Actualisez la liste et vérifiez les lignes avant de réessayer.',
      )
    const { rows } = await db.query(
      `WITH serial AS (
        UPDATE clinics SET next_number=next_number+$2 WHERE id=$1 RETURNING next_number-$2 AS start
      ) INSERT INTO patients(clinic_id,profile,number)
        SELECT $1,source.value,serial.start+source.ordinality-1
        FROM serial CROSS JOIN jsonb_array_elements($3::jsonb) WITH ORDINALITY AS source
        RETURNING id`,
      [clinicId, profiles.length, JSON.stringify(profiles)],
    )
    await db.query(
      "INSERT INTO events(clinic_id,actor_id,action,patient_id) SELECT $1,$2,'Dossier importé',unnest($3::uuid[])",
      [clinicId, req.actor.id, rows.map((r) => r.id)],
    )
    await audit(db, req.ctx, 'Import CSV · ' + rows.length + ' dossier(s)')
    return rows.length
  })
  res.status(201).json({ count: created })
})
transferRouter.post('/transfer/export', async (req, res) => {
  requireOwner(req)
  const ids = z.array(idSchema).min(1).max(20000).parse(req.body.ids)
  const result = await transaction(async (db) => {
    const { rows } = await db.query(
      `SELECT profile,number,archived_at IS NOT NULL AS archived FROM patients
      WHERE clinic_id=$1 AND id=ANY($2::uuid[]) ORDER BY number`,
      [req.ctx.clinicId, ids],
    )
    if (rows.length !== ids.length)
      throw new HttpError(409, 'La liste a changé. Actualisez la page avant de recommencer.')
    await audit(db, req.ctx, 'Export CSV · ' + rows.length + ' dossier(s)')
    return rows
  })
  res.json(result)
})
