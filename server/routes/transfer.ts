import type { PoolClient } from 'pg'
import { today } from '../../shared/dates.ts'
import { Router } from 'express'
import { z } from 'zod'
import { transaction, pool } from '../db.ts'
import { requireOwner, audit, HttpError, conflict, type Context } from '../http.ts'
import { importSchema, patientIndex, sourceRefSchema, type ImportKind } from '../../shared/transfer.ts'
import { idSchema, versionSchema } from '../../shared/models.ts'
import { scheduleLock } from './planning.ts'

export const transferRouter = Router({ mergeParams: true })
export async function beginImport(db: PoolClient, ctx: Context, kind: ImportKind, total: number) {
  const {
    rows: [r],
  } = await db.query(
    'INSERT INTO import_runs(clinic_id,created_by,kind,total) VALUES($1,$2,$3,$4) RETURNING id',
    [ctx.clinicId, ctx.user.id, kind, total],
  )
  return r.id as string
}
transferRouter.get('/transfer/runs', async (req, res) => {
  requireOwner(req)
  const { rows } = await pool.query(
    `SELECT r.id,r.kind,r.total,u.name AS author,r.created_at AS "createdAt",
    CASE WHEN r.kind='profiles' THEN (SELECT count(*) FROM patients p WHERE p.clinic_id=r.clinic_id AND p.import_id=r.id)
    WHEN r.kind='notes' THEN (SELECT count(*) FROM notes n WHERE n.clinic_id=r.clinic_id AND n.import_id=r.id)
    WHEN r.kind='files' THEN (SELECT count(*) FROM patient_files f WHERE f.clinic_id=r.clinic_id AND f.import_id=r.id)
    ELSE (SELECT count(*) FROM visits v WHERE v.clinic_id=r.clinic_id AND v.import_id=r.id) END::int AS remaining
    FROM import_runs r LEFT JOIN "user" u ON u.id=r.created_by
    WHERE r.clinic_id=$1 ORDER BY r.created_at DESC`,
    [req.ctx.clinicId],
  )
  res.json(rows)
})
transferRouter.post('/transfer/import', async (req, res) => {
  requireOwner(req)
  const { profiles, references } = importSchema.parse(req.body)
  const { clinicId } = req.ctx
  const created = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const existing = await db.query(
      `SELECT profile->>'firstName' AS "firstName",profile->>'lastName' AS "lastName",
      profile->>'birthDate' AS "birthDate",source_ref FROM patients WHERE clinic_id=$1 FOR SHARE`,
      [clinicId],
    )
    const check = patientIndex(existing.rows)
    if (!profiles.every((p) => check(p)))
      throw new HttpError(
        409,
        'Un dossier similaire existe déjà. Actualisez la liste et vérifiez les lignes avant de réessayer.',
      )
    const taken = new Set(existing.rows.map((r) => r.source_ref).filter(Boolean))
    if (references?.some((s) => s && taken.has(s)))
      throw new HttpError(
        409,
        'Une référence existe déjà dans le cabinet. Actualisez la liste et vérifiez les lignes.',
      )
    const importId = await beginImport(db, req.ctx, 'profiles', profiles.length)
    const { rows } = await db.query(
      `WITH serial AS (
        UPDATE clinics SET next_number=next_number+$2 WHERE id=$1 RETURNING next_number-$2 AS start
      ) INSERT INTO patients(clinic_id,profile,number,source_ref,import_id)
        SELECT $1,source.value,serial.start+source.ordinality-1,nullif(($4::text[])[source.ordinality],''),$5
        FROM serial CROSS JOIN jsonb_array_elements($3::jsonb) WITH ORDINALITY AS source
        RETURNING id`,
      [clinicId, profiles.length, JSON.stringify(profiles), references ?? [], importId],
    )
    await db.query(
      `INSERT INTO care_items(clinic_id,patient_id,author_id,kind,day,data)
      SELECT clinic_id,id,$3,'progress',$4,jsonb_build_object('kind','progress','source','Import CSV','memo','',
        'appliance',profile->>'appliance','step',profile->'step','total',profile->'total','stage',profile->>'stage','nextCheck',profile->>'nextCheck')
      FROM patients WHERE clinic_id=$1 AND import_id=$2 AND ((profile->>'total')::int>0 OR profile->>'startDate'<>'')`,
      [clinicId, importId, req.actor.id, today()],
    )
    await db.query(
      "INSERT INTO events(clinic_id,actor_id,action,patient_id) SELECT $1,$2,'Dossier importé',unnest($3::uuid[])",
      [clinicId, req.actor.id, rows.map((r) => r.id)],
    )
    await audit(db, req.ctx, 'Import CSV · ' + rows.length + ' dossier(s)')
    return { count: rows.length, importId }
  })
  res.status(201).json(created)
})
transferRouter.patch('/transfer/reference/:id', async (req, res) => {
  requireOwner(req)
  const id = idSchema.parse(req.params.id)
  const { sourceRef, version } = z
    .object({ sourceRef: sourceRefSchema, version: versionSchema })
    .strict()
    .parse(req.body)
  const { clinicId } = req.ctx
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    if (sourceRef) {
      const other = await db.query(
        'SELECT id FROM patients WHERE clinic_id=$1 AND source_ref=$2 AND id<>$3',
        [clinicId, sourceRef, id],
      )
      if (other.rowCount)
        throw new HttpError(409, 'Cette référence est déjà utilisée par un autre dossier.')
    }
    const result = await db.query(
      `UPDATE patients SET source_ref=nullif($3,''),version=version+1,updated_at=now()
      WHERE clinic_id=$1 AND id=$2 AND archived_at IS NULL AND version=$4`,
      [clinicId, id, sourceRef, version],
    )
    if (!result.rowCount) throw conflict()
    await audit(
      db,
      req.ctx,
      sourceRef ? 'Référence d’origine modifiée' : 'Référence d’origine retirée',
      id,
    )
  })
  res.json({ ok: true })
})
transferRouter.post('/transfer/index', async (req, res) => {
  requireOwner(req)
  const ids = z.array(idSchema).min(1).max(20000).parse(req.body.ids)
  const records = await transaction(async (db) => {
    const { rows } = await db.query(
      `SELECT source_ref AS "sourceRef",number,profile->>'firstName' AS "firstName",
      profile->>'lastName' AS "lastName",profile->>'birthDate' AS "birthDate",archived_at IS NOT NULL AS archived
      FROM patients WHERE clinic_id=$1 AND id=ANY($2::uuid[]) ORDER BY number`,
      [req.ctx.clinicId, ids],
    )
    if (rows.length !== ids.length) throw conflict()
    await audit(db, req.ctx, 'Export des correspondances entre dossiers · ' + rows.length)
    return rows
  })
  res.json(records)
})
transferRouter.post('/transfer/export', async (req, res) => {
  requireOwner(req)
  const ids = z.array(idSchema).min(1).max(20000).parse(req.body.ids)
  const result = await transaction(async (db) => {
    const { rows } = await db.query(
      `SELECT profile,number,source_ref AS "sourceRef",archived_at IS NOT NULL AS archived FROM patients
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

import { rateLimit } from 'express-rate-limit'

import { archiveInput } from '../../shared/transfer.ts'
import { makeArchive, overview } from '../archive.ts'
const archiveLimit = rateLimit({
  windowMs: 60000,
  limit: 8,
  keyGenerator: (req) => req.actor.id,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Patientez avant de demander une nouvelle archive.' },
})
transferRouter.get('/transfer/summary', async (req, res) => {
  requireOwner(req)
  const patientId = idSchema.optional().parse(req.query.patientId) ?? null
  res.json(await overview(pool, req.ctx.clinicId, patientId))
})
transferRouter.post('/transfer/archive', archiveLimit, async (req, res) => {
  requireOwner(req)
  const { patientId, includeFiles } = archiveInput.parse(req.body)
  try {
    const finish = await transaction(async (db) => {
      await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
      await db.query("SET LOCAL TIME ZONE 'UTC'")
      const summary = await overview(db, req.ctx.clinicId, patientId)
      await audit(
        db,
        req.ctx,
        (patientId ? 'Export du dossier' : 'Export du cabinet') +
          (includeFiles ? ' avec originaux' : ' sans originaux'),
        patientId,
      )
      return makeArchive(db, res, req.ctx.clinicId, patientId, includeFiles, summary)
    })
    finish()
  } catch (error) {
    if (res.destroyed) return
    if (!res.headersSent) throw error
    console.error(
      'Échec de l’export',
      error instanceof Error ? error.name : 'interne',
      (error as { code?: string })?.code || '',
    )
    res.destroy()
  }
})
