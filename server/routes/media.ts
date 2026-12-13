import { looksLikeStl, parseStl } from '../../shared/stl.ts'
import express, { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { PoolClient } from 'pg'
import sharp from 'sharp'
import { pool, transaction } from '../db.ts'
import { absent, audit, conflict, HttpError, requirePractitioner } from '../http.ts'
import { idSchema, versionSchema } from '../../shared/models.ts'
import { saveDrawing } from '../../shared/annotations.ts'
import { z } from 'zod'
import {
  fileMetaSchema,
  renameSchema,
  cabinetLimit,
  uploadSize,
  type FileMeta,
} from '../../shared/media.ts'
import { activePatient } from './patients.ts'
import { scheduleLock } from './planning.ts'

export const mediaRouter = Router({ mergeParams: true })
const root = '/patients/:id/files'
const available = " ($3::boolean OR category='Administratif') "
const formatError = () =>
  new HttpError(
    422,
    'Fichier illisible ou non pris en charge. Utilisez un PDF, un STL ou une photo JPEG, PNG ou WebP de 8 Mo maximum. Les photos sont limitées à 36 mégapixels.',
  )
type Content = { original: Buffer; preview: Buffer | null; display: Buffer | null; mime: string }
const imageTypes = { jpeg: 'image/jpeg', webp: 'image/webp', png: 'image/png' }
export async function inspectFile(original: Buffer): Promise<Content> {
  if (!Buffer.isBuffer(original) || original.length < 16 || original.length > uploadSize)
    throw formatError()
  if (
    original.subarray(0, 5).toString('ascii') === '%PDF-' &&
    original.subarray(-2048).includes('%%EOF')
  ) {
    return { original, preview: null, display: null, mime: 'application/pdf' }
  }
  if (looksLikeStl(original)) {
    try {
      parseStl(original)
    } catch {
      throw new HttpError(
        422,
        'Modèle STL vide ou illisible. Choisissez un STL binaire ou ASCII de 8 Mo maximum.',
      )
    }
    return { original, display: null, preview: null, mime: 'model/stl' }
  }
  try {
    const img = sharp(original, { limitInputPixels: 36_000_000, failOn: 'warning' })
    const info = await img.metadata()
    if (!['jpeg', 'webp', 'png'].includes(info.format) || (info.pages ?? 1) > 1) throw formatError()
    const mime = imageTypes[info.format as keyof typeof imageTypes]
    const display = await img
      .rotate()
      .resize(2300, 2300, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 90 })
      .toBuffer()
    const preview = await sharp(display)
      .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer()
    return { original, display, preview, mime }
  } catch {
    throw formatError()
  }
}
export async function insertFile(
  db: PoolClient,
  clinicId: string,
  id: string,
  author: string,
  meta: FileMeta,
  file: Content,
  importId: string | null = null,
) {
  const result = await db.query(
    `INSERT INTO patient_files(clinic_id,patient_id,author_id,title,category,file_date,mime,size,original,preview,display,import_id)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
    [
      clinicId,
      id,
      author,
      meta.title,
      meta.category,
      meta.date,
      file.mime,
      file.original.length,
      file.original,
      file.preview,
      file.display,
      importId,
    ],
  )
  return result.rows[0]
}
export const quota = `SELECT ((SELECT COALESCE(sum(size),0) FROM patient_files WHERE clinic_id=$1)
    +(SELECT COALESCE(sum(size),0) FROM expense_files WHERE clinic_id=$1))::int AS usage`
mediaRouter.get(root, async (req, res) => {
  const { clinicId, role } = req.ctx
  const [list, sizes] = await Promise.all([
    pool.query(
      `SELECT f.id,f.title,f.category,to_char(file_date,'YYYY-MM-DD') AS date,f.mime,f.size,f.version,f.created_at AS "createdAt",u.name AS author,
        CASE WHEN $3 THEN COALESCE((SELECT max(a.revision) FROM photo_annotations a
          WHERE a.clinic_id=f.clinic_id AND a.patient_id=f.patient_id AND a.file_id=f.id),0) ELSE 0 END AS revision
      FROM patient_files f LEFT JOIN "user" u ON u.id=f.author_id
      WHERE clinic_id=$1 AND patient_id=$2 AND ${available} ORDER BY file_date DESC,created_at DESC`,
      [clinicId, idSchema.parse(req.params.id), role !== 'assistant'],
    ),
    pool.query(quota, [clinicId]),
  ])
  res.json({ files: list.rows, usage: sizes.rows[0].usage })
})
export const uploadLimit = rateLimit({
  windowMs: 60000,
  limit: 40,
  keyGenerator: (req) => req.actor.id,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Trop d’envois. Patientez une minute.' },
})
mediaRouter.post(
  root,
  uploadLimit,
  express.raw({ type: 'application/octet-stream', limit: uploadSize, inflate: false }),
  async (req, res) => {
    const id = idSchema.parse(req.params.id)
    const { clinicId } = req.ctx
    let input: unknown
    try {
      input = JSON.parse(decodeURIComponent(req.get('X-File-Info') ?? ''))
    } catch {
      throw new HttpError(422, 'Informations du fichier manquantes.')
    }
    const { letter, ...meta } = fileMetaSchema
      .extend({
        letter: z.object({ id: idSchema, version: versionSchema }).strict().optional(),
      })
      .strict()
      .parse(input)
    if (meta.category !== 'Administratif') requirePractitioner(req)
    const file = await inspectFile(req.body)
    if (letter) {
      requirePractitioner(req)
      if (meta.category !== 'Courrier' || file.mime !== 'application/pdf')
        throw new HttpError(422, 'La copie d’un courrier doit être un fichier PDF.')
    }
    if (file.mime === 'model/stl') {
      requirePractitioner(req)
      meta.category = 'Modèle'
    }
    const result = await transaction(async (db) => {
      await scheduleLock(db, clinicId)
      await activePatient(db, clinicId, id)
      const { rows } = await db.query(quota, [clinicId])
      if (rows[0].usage + file.original.length > cabinetLimit(req.actor.demoUntil))
        throw new HttpError(
          409,
          'L’espace de démonstration du cabinet est plein. Supprimez des fichiers avant de réessayer.',
        )
      const result = await insertFile(db, clinicId, id, req.actor.id, meta, file)
      if (letter) {
        const linked = await db.query(
          `UPDATE letters SET copy_id=$5,version=version+1,updated_at=now()
           WHERE clinic_id=$1 AND patient_id=$2 AND id=$3 AND version=$4 AND copy_id IS NULL
            AND status IN ('ready','delivered','answered') AND info->>'subject'=$6 AND info->>'date'=$7`,
          [clinicId, id, letter.id, letter.version, result.id, meta.title, meta.date],
        )
        if (!linked.rowCount)
          throw new HttpError(
            409,
            'Ce courrier a changé ou sa copie est déjà classée. Actualisez le dossier.',
          )
      }
      await audit(db, req.ctx, letter ? 'Copie d’un courrier classée' : 'Fichier ajouté au dossier', id)
      return result
    })
    res.status(201).json(result)
  },
)
mediaRouter.get(root + '/:fileId/annotations', async (req, res) => {
  requirePractitioner(req)
  const keys = [req.ctx.clinicId, idSchema.parse(req.params.id), idSchema.parse(req.params.fileId)]
  const requested = z.coerce.number().int().min(1).max(2147483647).optional().parse(req.query.revision)
  const { rows } = await pool.query(
    `SELECT a.revision,a.title,u.name AS author,a.created_at AS "createdAt",
      CASE WHEN a.revision=COALESCE($4::integer,max(a.revision) OVER()) THEN a.marks END AS marks,
      CASE WHEN a.revision=COALESCE($4::integer,max(a.revision) OVER()) THEN a.notes END AS notes
      FROM photo_annotations a LEFT JOIN "user" u ON u.id=a.author_id
      WHERE a.clinic_id=$1 AND a.patient_id=$2 AND a.file_id=$3 ORDER BY a.revision DESC`,
    [...keys, requested ?? null],
  )
  const current = rows.find((v) => v.marks !== null)
  if (requested && !current) throw absent()
  res.json({
    versions: rows.map(({ revision, title, author, createdAt }) => ({
      revision,
      title,
      author,
      createdAt,
    })),
    current: current ?? null,
  })
})
mediaRouter.post(root + '/:fileId/annotations', uploadLimit, async (req, res) => {
  requirePractitioner(req)
  const id = idSchema.parse(req.params.id)
  const fileId = idSchema.parse(req.params.fileId)
  const { clinicId, user } = req.ctx
  const {
    version,
    drawing: { title, notes, marks },
  } = saveDrawing.parse(req.body)
  const result = await transaction(async (db) => {
    await activePatient(db, clinicId, id)
    const keys = [clinicId, id, fileId]
    const saved = await db.query(
      `UPDATE patient_files SET version=version+1
      WHERE clinic_id=$1 AND patient_id=$2 AND id=$3 AND version=$4 AND mime LIKE 'image/%' RETURNING version`,
      [...keys, version],
    )
    if (!saved.rowCount) throw conflict()
    const history = await db.query(
      `INSERT INTO photo_annotations
      (clinic_id,patient_id,file_id,revision,author_id,title,notes,marks)
      SELECT $1,$2,$3,coalesce(max(revision),0)+1,$4,$5,$6,$7::jsonb
      FROM photo_annotations WHERE clinic_id=$1 AND patient_id=$2 AND file_id=$3
      RETURNING revision`,
      [...keys, user.id, title, notes, JSON.stringify(marks)],
    )
    await audit(db, req.ctx, 'Nouvelle version des annotations photo', id)
    return { ...saved.rows[0], ...history.rows[0] }
  })
  res.status(201).json(result)
})
mediaRouter.get(root + '/:fileId/:view', async (req, res) => {
  const { clinicId, role } = req.ctx
  const view = req.params.view
  if (view !== 'original' && view !== 'preview' && view !== 'display') throw absent()
  const id = idSchema.parse(req.params.id)
  const { rows } = await pool.query(
    `SELECT ${view} AS content,title,mime FROM patient_files
    WHERE clinic_id=$1 AND patient_id=$2 AND ${available} AND id=$4`,
    [clinicId, id, role !== 'assistant', idSchema.parse(req.params.fileId)],
  )
  const row = rows[0]
  if (!row?.content) throw absent()
  if (view === 'original') {
    const ext = row.mime.split('/')[1]
    const name = row.title.replace(/[^\p{L}\p{M}0-9 _-]/gu, '_').slice(0, 120)
    res.attachment((name || 'document') + '.' + ext)
    await transaction(async (db) => audit(db, req.ctx, 'Original téléchargé', id))
  }
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox")
  res.type(view === 'original' ? row.mime : 'image/webp').send(row.content)
})
mediaRouter.patch(root + '/:fileId', async (req, res) => {
  const { clinicId, role } = req.ctx
  const id = idSchema.parse(req.params.id)
  const { meta, version } = renameSchema.parse(req.body)
  const fileId = idSchema.parse(req.params.fileId)
  if (meta.category !== 'Administratif') requirePractitioner(req)
  await transaction(async (db) => {
    await activePatient(db, clinicId, id)
    if (meta.category === 'Administratif') {
      const linked = await db.query(
        `SELECT 1 FROM letters WHERE clinic_id=$1 AND patient_id=$2 AND copy_id=$3
        UNION ALL SELECT 1 FROM letter_events WHERE clinic_id=$1 AND patient_id=$2 AND file_id=$3 LIMIT 1`,
        [clinicId, id, fileId],
      )
      if (linked.rowCount)
        throw new HttpError(409, 'Ce document est lié à un courrier réservé aux praticiens.')
    }
    const result = await db.query(
      `UPDATE patient_files SET title=$6,category=$7,file_date=$8,version=version+1
      WHERE clinic_id=$1 AND patient_id=$2 AND ${available} AND id=$4 AND version=$5`,
      [clinicId, id, role !== 'assistant', fileId, version, meta.title, meta.category, meta.date],
    )
    if (!result.rowCount) throw conflict()
    await audit(db, req.ctx, 'Fichier reclassé', id)
  })
  res.json({ ok: true })
})
mediaRouter.delete(root + '/:fileId', async (req, res) => {
  requirePractitioner(req)
  const { clinicId } = req.ctx
  const id = idSchema.parse(req.params.id)
  const version = versionSchema.parse(req.body.version)
  await transaction(async (db) => {
    await activePatient(db, clinicId, id)
    const result = await db.query(
      'DELETE FROM patient_files WHERE clinic_id=$1 AND patient_id=$2 AND id=$3 AND version=$4',
      [clinicId, id, idSchema.parse(req.params.fileId), version],
    )
    if (!result.rowCount) throw conflict()
    await audit(db, req.ctx, 'Fichier supprimé', id)
  })
  res.json({ ok: true })
})
