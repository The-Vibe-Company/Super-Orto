import { Router, type Request } from 'express'
import { z } from 'zod'
import type { PoolClient } from 'pg'
import {
  letterSchema,
  letterTemplateSchema,
  letterActionSchema,
  letterStates,
  allowedLetterAction,
  type Letter,
  type LetterDetails,
  type LetterInput,
} from '../../shared/letters.ts'
import { contactPlace } from '../../shared/directory.ts'
import {
  idSchema,
  versionSchema,
  reference,
  patientName,
  clinicSettingsSchema,
} from '../../shared/models.ts'
import { formatDay } from '../../shared/dates.ts'
import { pool, transaction } from '../db.ts'
import { absent, conflict, HttpError, audit, requirePractitioner, type Context } from '../http.ts'
import { activePatient } from './patients.ts'
import { scheduleLock } from './planning.ts'
import { readContact } from './directory.ts'

export const letterRouter = Router({ mergeParams: true })
const fields = `id,info,status,version,patient_id AS "patientId",contact_id AS "contactId",updated_at AS "updatedAt",
approved_at AS "approvedAt",approved_by AS "approvedBy",delivered_at AS "deliveredAt",answered_at AS "answeredAt",void_reason AS "voidReason"`
const templateFields = 'id,version,name,subject,body'
letterRouter.get('/letter-templates', async (req, res) => {
  requirePractitioner(req)
  const { rows } = await pool.query(
    'SELECT ' + templateFields + ' FROM letter_templates WHERE clinic_id=$1 ORDER BY name,id',
    [req.ctx.clinicId],
  )
  res.json(rows)
})
letterRouter.post('/letter-templates', async (req, res) => {
  requirePractitioner(req)
  const input = letterTemplateSchema.parse(req.body)
  const result = await transaction(async (db) => {
    const { rows } = await db.query(
      'INSERT INTO letter_templates(clinic_id,name,subject,body) VALUES($1,$2,$3,$4) RETURNING ' +
        templateFields,
      [req.ctx.clinicId, input.name, input.subject, input.body],
    )
    await audit(db, req.ctx, 'Modèle de courrier créé')
    return rows[0]
  })
  res.status(201).json(result)
})
letterRouter.put('/letter-templates/:id', async (req, res) => {
  requirePractitioner(req)
  const id = idSchema.parse(req.params.id)
  const { input, version } = z
    .object({ input: letterTemplateSchema, version: versionSchema })
    .parse(req.body)
  const result = await transaction(async (db) => {
    const { rows } = await db.query(
      'UPDATE letter_templates SET name=$4,subject=$5,body=$6,version=version+1 WHERE clinic_id=$1 AND id=$2 AND version=$3 RETURNING ' +
        templateFields,
      [req.ctx.clinicId, id, version, input.name, input.subject, input.body],
    )
    if (!rows[0]) throw conflict()
    await audit(db, req.ctx, 'Modèle de courrier modifié')
    return rows[0]
  })
  res.json(result)
})
letterRouter.delete('/letter-templates/:id', async (req, res) => {
  requirePractitioner(req)
  const id = idSchema.parse(req.params.id)
  const { version } = z.object({ version: versionSchema }).parse(req.body)
  await transaction(async (db) => {
    const { rowCount } = await db.query(
      'DELETE FROM letter_templates WHERE clinic_id=$1 AND id=$2 AND version=$3',
      [req.ctx.clinicId, id, version],
    )
    if (!rowCount) throw conflict()
    await audit(db, req.ctx, 'Modèle de courrier supprimé')
  })
  res.status(204).end()
})

export async function makeEnvelope(
  db: PoolClient,
  ctx: Context,
  v: LetterInput,
): Promise<LetterDetails> {
  const { clinicId } = ctx
  const target = await readContact(db, clinicId, v.contactId)
  const {
    rows: [row],
  } = await db.query(
    'SELECT p.number,p.profile,c.name,c.settings FROM patients p JOIN clinics c ON c.id=p.clinic_id WHERE p.clinic_id=$1 AND p.id=$2 AND p.archived_at IS NULL',
    [clinicId, v.patientId],
  )
  if (!row) throw absent()
  const { address, phone } = clinicSettingsSchema.parse(row.settings)
  const { profile: p } = row
  return {
    subject: v.subject,
    body: v.body,
    date: v.date,
    replyBy: v.replyBy,
    identity: [patientName(p), p.birthDate && formatDay(p.birthDate), reference(row.number)]
      .filter(Boolean)
      .join(' · '),
    recipient: [target.name, target.practice, contactPlace(target)].filter(Boolean).join('\n'),
    clinicName: row.name,
    address,
    phone,
    author: ctx.user.name,
  }
}
letterRouter.get('/letters', async (req, res) => {
  requirePractitioner(req)
  const patientId = idSchema.optional().parse(req.query.patientId)
  const { rows } = await pool.query(
    'SELECT ' +
      fields +
      ' FROM letters WHERE clinic_id=$1 AND ($2::uuid IS NULL OR patient_id=$2) ORDER BY updated_at DESC',
    [req.ctx.clinicId, patientId ?? null],
  )
  res.json(rows)
})
async function locked(db: PoolClient, req: Request, id: string, version: number) {
  const { clinicId } = req.ctx
  await scheduleLock(db, clinicId)
  const {
    rows: [letter],
  } = await db.query<Letter>(
    'SELECT ' + fields + ' FROM letters WHERE clinic_id=$1 AND id=$2 FOR UPDATE',
    [clinicId, id],
  )
  if (!letter) throw absent()
  if (letter.version !== version) throw conflict()
  await activePatient(db, clinicId, letter.patientId)
  return letter
}
letterRouter.post('/letters', async (req, res) => {
  requirePractitioner(req)
  const input = letterSchema.parse(req.body)
  const { clinicId } = req.ctx
  const result = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    await activePatient(db, clinicId, input.patientId)
    const info = await makeEnvelope(db, req.ctx, input)
    const { rows } = await db.query(
      'INSERT INTO letters(clinic_id,patient_id,contact_id,info) VALUES($1,$2,$3,$4) RETURNING ' +
        fields,
      [clinicId, input.patientId, input.contactId, info],
    )
    await audit(db, req.ctx, 'Brouillon de courrier créé', input.patientId)
    return rows[0]
  })
  res.status(201).json(result)
})
letterRouter.put('/letters/:id', async (req, res) => {
  requirePractitioner(req)
  const id = idSchema.parse(req.params.id)
  const { version, input } = z
    .object({ version: versionSchema, input: letterSchema })
    .strict()
    .parse(req.body)
  const updated = await transaction(async (db) => {
    const current = await locked(db, req, id, version)
    if (current.status !== 'draft' || current.patientId !== input.patientId) throw conflict()
    const info = await makeEnvelope(db, req.ctx, input)
    const { rows } = await db.query(
      'UPDATE letters SET contact_id=$3,info=$4,updated_at=now(),version=version+1 WHERE clinic_id=$1 AND id=$2 RETURNING ' +
        fields,
      [req.ctx.clinicId, id, input.contactId, info],
    )
    await audit(db, req.ctx, 'Brouillon de courrier modifié', input.patientId)
    return rows[0]
  })
  res.json(updated)
})
letterRouter.patch('/letters/:id', async (req, res) => {
  requirePractitioner(req)
  const id = idSchema.parse(req.params.id)
  const { version, to, reason } = letterActionSchema.parse(req.body)
  const current = await transaction(async (db) => {
    const letter = await locked(db, req, id, version)
    if (!allowedLetterAction(letter.status, to)) throw conflict()
    if (to === 'ready') {
      if (!letter.contactId) throw new HttpError(409, 'Choisissez un correspondant dans le brouillon.')
      const fresh = await makeEnvelope(db, req.ctx, {
        ...letter.info,
        patientId: letter.patientId,
        contactId: letter.contactId,
      })
      for (const key of ['recipient', 'identity', 'clinicName', 'address', 'phone'] as const) {
        if (letter.info[key] !== fresh[key])
          throw new HttpError(
            409,
            'Les coordonnées ont changé. Ouvrez le brouillon et enregistrez-le à nouveau avant de valider.',
          )
      }
    }
    const { rows } = await db.query(
      `UPDATE letters SET status=$3,updated_at=now(),version=version+1,
    approved_at=CASE WHEN $3='ready' THEN now() ELSE approved_at END,
    approved_by=CASE WHEN $3='ready' THEN $4 ELSE approved_by END,
    delivered_at=CASE WHEN $3='delivered' THEN now() ELSE delivered_at END,
    answered_at=CASE WHEN $3='answered' THEN now() ELSE answered_at END,
    void_reason=CASE WHEN $3='void' THEN $5 END
    WHERE clinic_id=$1 AND id=$2 RETURNING ${fields}`,
      [req.ctx.clinicId, id, to, req.actor.name, reason],
    )
    await audit(db, req.ctx, 'Courrier · ' + letterStates[to], letter.patientId)
    return rows[0]
  })
  res.json(current)
})
