import { Router } from 'express'
import { z } from 'zod'
import type { PoolClient } from 'pg'
import { pool, transaction } from '../db.ts'
import { audit, conflict } from '../http.ts'
import { idSchema, versionSchema } from '../../shared/models.ts'
import { coverageSchema, coverageStates, type CoverageInput } from '../../shared/coverage.ts'
import { activePatient } from './patients.ts'
export const coverageRouter = Router({ mergeParams: true })
const fields =
  'r.id,r.version,r.patient_id AS "patientId",r.data,u.name AS author,r.created_at AS "createdAt",r.updated_at AS "updatedAt"'
coverageRouter.get('/coverage', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT ${fields} FROM coverage_requests r LEFT JOIN "user" u ON u.id=r.author_id
    WHERE clinic_id=$1 ORDER BY updated_at DESC`,
    [req.ctx.clinicId],
  )
  res.json(rows.map(({ data, ...row }) => ({ ...data, ...row })))
})
export async function insertCoverage(
  db: PoolClient,
  clinicId: string,
  user: string,
  request: CoverageInput,
) {
  const { patientId, ...data } = request
  const result = await db.query(
    'INSERT INTO coverage_requests(clinic_id,patient_id,author_id,data) VALUES($1,$2,$3,$4) RETURNING id',
    [clinicId, patientId, user, data],
  )
  return result.rows[0]
}
coverageRouter.post('/coverage', async (req, res) => {
  const request = coverageSchema.parse(req.body)
  const { clinicId } = req.ctx
  const result = await transaction(async (db) => {
    await activePatient(db, clinicId, request.patientId)
    const result = await insertCoverage(db, clinicId, req.actor.id, request)
    await audit(db, req.ctx, 'Suivi d’accord créé · ' + coverageStates[request.state], request.patientId)
    return result
  })
  res.status(201).json(result)
})
coverageRouter.put('/coverage/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { request, version } = z
    .object({ request: coverageSchema, version: versionSchema })
    .parse(req.body)
  const { patientId, ...data } = request
  const { clinicId } = req.ctx
  await transaction(async (db) => {
    await activePatient(db, clinicId, patientId)
    const result = await db.query(
      'UPDATE coverage_requests SET data=$5,version=version+1,author_id=$6,updated_at=now() WHERE clinic_id=$1 AND patient_id=$2 AND id=$3 AND version=$4',
      [clinicId, patientId, id, version, data, req.actor.id],
    )
    if (!result.rowCount) throw conflict()
    await audit(db, req.ctx, 'Suivi d’accord · ' + coverageStates[data.state], patientId)
  })
  res.json({ ok: true })
})
