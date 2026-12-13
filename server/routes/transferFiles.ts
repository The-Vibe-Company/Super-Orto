import { createHash } from 'node:crypto'
import express, { Router } from 'express'
import { z } from 'zod'
import {
  batchBytes,
  indexBytes,
  originalKey,
  readIndex,
  type ExistingOriginal,
  type OriginalIndex,
} from '../../shared/documentImport.ts'
import { cabinetLimit } from '../../shared/media.ts'
import { pool, transaction } from '../db.ts'
import { HttpError, requireOwner } from '../http.ts'
import { inspectFile, insertFile, quota, uploadLimit } from './media.ts'
import { scheduleLock } from './planning.ts'
import { beginImport } from './transfer.ts'
import { checkPeople, logHistory } from './transferHistory.ts'

export const transferFilesRouter = Router({ mergeParams: true })
// Only the owner sees the catalogue. It covers files added outside migration too.
const digests = `SELECT patient_id AS "patientId",encode(sha256(original),'hex') AS sha256
  FROM patient_files WHERE clinic_id=$1`
transferFilesRouter.get('/transfer/files', async (req, res) => {
  requireOwner(req)
  const params = [req.ctx.clinicId]
  const [existing, sizes] = await Promise.all([
    pool.query<ExistingOriginal>(digests, params),
    pool.query(quota, params),
  ])
  res.json({
    files: existing.rows,
    usage: sizes.rows[0].usage,
    maximum: cabinetLimit(req.actor.demoUntil),
  } satisfies OriginalIndex)
})

function parse(data: unknown) {
  if (!Buffer.isBuffer(data)) throw new HttpError(422, 'Un lot de documents est attendu.')
  try {
    return readIndex(data)
  } catch (e) {
    if (e instanceof z.ZodError) throw e
    throw new HttpError(
      422,
      'Le lot de documents est incomplet ou illisible. Aucun document enregistré.',
    )
  }
}
transferFilesRouter.post(
  '/transfer/import/files',
  (req, _res, next) => {
    requireOwner(req)
    next()
  },
  uploadLimit,
  express.raw({ type: 'application/octet-stream', limit: batchBytes + indexBytes + 4, inflate: false }),
  async (req, res) => {
    const { rows, start } = parse(req.body)
    const clinicId = req.ctx.clinicId
    const original: Buffer = req.body
    const bytes = original.length - start
    const maximum = cabinetLimit(req.actor.demoUntil)
    const files: Awaited<ReturnType<typeof inspectFile>>[] = []
    let offset = start
    // Decode before taking the clinic lock. Avoid processing all images in parallel.
    for (const row of rows) {
      const file = original.subarray(offset, offset + row.size)
      offset += row.size
      try {
        if (createHash('sha256').update(file).digest('hex') !== row.sha256)
          throw new HttpError(422, 'Le contenu du fichier a changé depuis la préparation.')
        const content = await inspectFile(file)
        if (content.mime !== row.mime)
          throw new HttpError(422, 'Le format du fichier ne correspond pas à son extension.')
        files.push(content)
      } catch (e) {
        if (e instanceof HttpError)
          throw new HttpError(
            422,
            'Ligne ' + row.line + ' · ' + e.message + ' Aucun document enregistré.',
          )
        throw e
      }
    }
    const result = await transaction(async (db) => {
      await scheduleLock(db, clinicId)
      await checkPeople(db, clinicId, rows)
      const ids = [...new Set(rows.map((r) => r.patientId))]
      const { rows: entries } = await db.query<ExistingOriginal>(
        digests + ' AND patient_id=ANY($2::uuid[])',
        [clinicId, ids],
      )
      const known = new Set(entries.map(originalKey))
      const duplicateLines = rows.filter((r) => known.has(originalKey(r))).map((r) => r.line)
      if (duplicateLines.length) return { duplicateLines }
      const sizes = await db.query(quota, [clinicId])
      if (sizes.rows[0].usage + bytes > maximum)
        throw new HttpError(
          409,
          'L’espace restant ne suffit pas pour ce lot. Aucun document enregistré.',
        )
      const importId = await beginImport(db, req.ctx, 'files', files.length)
      for (const [i, row] of rows.entries()) {
        await insertFile(db, clinicId, row.patientId, req.actor.id, row.meta, files[i], importId)
      }
      await logHistory(db, req.ctx, rows, 'Documents')
      return { importId, count: rows.length }
    })
    if (result.duplicateLines) {
      res
        .status(409)
        .json({
          error:
            'Certains documents sont déjà classés dans leur dossier. Aucun document de ce lot n’a été enregistré.',
          duplicateLines: result.duplicateLines,
        })
      return
    }
    res.status(201).json(result)
  },
)
