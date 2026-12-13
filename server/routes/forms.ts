import { randomBytes } from 'node:crypto'
import { Router, json } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import { idSchema, versionSchema } from '../../shared/models.ts'
import { familyKey, familyViewSchema } from '../../shared/family.ts'
import {
  accepts,
  answersSchema,
  examples,
  formSchema,
  issueSchema,
  type FamilyForm,
  type FormTemplate,
  type PublicForm,
} from '../../shared/forms.ts'
import { pool, transaction } from '../db.ts'
import { absent, audit, conflict, HttpError, requirePractitioner, type Context } from '../http.ts'
import { activePatient } from './patients.ts'
import { member, scheduleLock } from './planning.ts'
import { grant, digest, familyLog, type Grant } from './familyGrant.ts'

export const questionnaireRouter = Router({ mergeParams: true })
export const formPublic = Router()
formPublic.use(
  rateLimit({ limit: 80, windowMs: 60000, legacyHeaders: false, standardHeaders: 'draft-8' }),
  json({ limit: '48kb' }),
)
const visible = "($2::boolean OR spec->>'clinical'='false')"
const unavailable = () => new HttpError(410, 'Ce questionnaire a été rempli, retiré ou a expiré.')
const publicFields = 'q.id,q.spec,q.expires_at AS "expiresAt"'
const pending = 'q.submitted_at IS NULL AND q.cancelled_at IS NULL AND q.expires_at>clock_timestamp()'
const templates = 'id,spec,version'
export async function waitingForms(ctx: Context) {
  const {
    rows: [result],
  } = await pool.query(
    `SELECT count(*)::int AS count FROM questionnaires WHERE clinic_id=$1 AND ${visible} AND submitted_at IS NOT NULL AND reviewed_at IS NULL`,
    [ctx.clinicId, ctx.role !== 'assistant'],
  )
  return result.count as number
}
export async function familyForms(db: PoolClient, l: Grant) {
  const { rows } = await db.query<FamilyForm>(
    `SELECT ${publicFields},m.ref FROM questionnaires q
  JOIN family_members m ON m.clinic_id=q.clinic_id AND m.link_id=q.link_id AND m.patient_id=q.patient_id
  JOIN patients p ON p.clinic_id=m.clinic_id AND p.id=m.patient_id AND p.archived_at IS NULL
  WHERE q.clinic_id=$1 AND q.link_id=$2 AND ${pending} ORDER BY q.created_at`,
    [l.clinicId, l.id],
  )
  return rows
}
questionnaireRouter.get('/forms/templates', async (req, res) => {
  const clinical = req.ctx.role !== 'assistant'
  const { rows } = await pool.query<FormTemplate>(
    'SELECT ' +
      templates +
      ' FROM form_templates WHERE clinic_id=$1 AND ' +
      visible +
      " ORDER BY spec->>'title'",
    [req.ctx.clinicId, clinical],
  )
  res.json({ custom: rows, standard: examples.filter((t) => clinical || !t.spec.clinical) })
})
questionnaireRouter.post('/forms/templates', async (req, res) => {
  requirePractitioner(req)
  const spec = formSchema.parse(req.body)
  const value = await transaction(async (db) => {
    const { rows } = await db.query(
      'INSERT INTO form_templates(clinic_id,spec) VALUES($1,$2) RETURNING ' + templates,
      [req.ctx.clinicId, spec],
    )
    await audit(db, req.ctx, 'Modèle de questionnaire créé')
    return rows[0]
  })
  res.status(201).json(value)
})
questionnaireRouter.put('/forms/templates/:id', async (req, res) => {
  requirePractitioner(req)
  const id = idSchema.parse(req.params.id)
  const { version, spec } = z
    .object({ version: versionSchema, spec: formSchema })
    .strict()
    .parse(req.body)
  const value = await transaction(async (db) => {
    const { rows } = await db.query(
      'UPDATE form_templates SET spec=$3,version=version+1 WHERE clinic_id=$1 AND id=$2 AND version=$4 RETURNING ' +
        templates,
      [req.ctx.clinicId, id, spec, version],
    )
    if (!rows[0]) throw conflict()
    await audit(db, req.ctx, 'Modèle de questionnaire mis à jour')
    return rows[0]
  })
  res.json(value)
})
questionnaireRouter.delete('/forms/templates/:id', async (req, res) => {
  requirePractitioner(req)
  const id = idSchema.parse(req.params.id)
  const { version } = z.object({ version: versionSchema }).parse(req.body)
  await transaction(async (db) => {
    const { rowCount } = await db.query(
      'DELETE FROM form_templates WHERE clinic_id=$1 AND id=$2 AND version=$3',
      [req.ctx.clinicId, id, version],
    )
    if (!rowCount) throw conflict()
    await audit(db, req.ctx, 'Modèle de questionnaire retiré')
  })
  res.status(204).end()
})
questionnaireRouter.get('/forms', async (req, res) => {
  const patientId = idSchema.optional().parse(req.query.patientId)
  const { rows } = await pool.query(
    `SELECT ${publicFields},q.patient_id AS "patientId",q.link_id AS "linkId",q.answers,q.created_at AS "createdAt",
    q.version,q.submitted_at AS "submittedAt",q.reviewed_at AS "reviewedAt",q.reviewer,
    CASE WHEN q.reviewed_at IS NOT NULL THEN 'reviewed' WHEN q.submitted_at IS NOT NULL THEN 'submitted'
    WHEN q.cancelled_at IS NOT NULL OR l.revoked_at IS NOT NULL OR (q.link_id IS NOT NULL AND m.ref IS NULL) THEN 'cancelled'
    WHEN q.expires_at<=now() THEN 'expired' ELSE 'pending' END AS status
    FROM questionnaires q LEFT JOIN family_links l ON l.clinic_id=q.clinic_id AND l.id=q.link_id
    LEFT JOIN family_members m ON m.clinic_id=q.clinic_id AND m.link_id=q.link_id AND m.patient_id=q.patient_id
    WHERE q.clinic_id=$1 AND ${visible} AND ($3::uuid IS NULL OR q.patient_id=$3) ORDER BY q.created_at DESC`,
    [req.ctx.clinicId, req.ctx.role !== 'assistant', patientId ?? null],
  )
  res.json(rows)
})
questionnaireRouter.post('/forms', async (req, res) => {
  const { templateId, templateVersion, patientId, days, linkId } = issueSchema.parse(req.body)
  const { clinicId } = req.ctx
  const key = linkId ? null : randomBytes(32).toString('base64url')
  const result = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const template =
      examples.find((t) => t.id === templateId) ??
      (
        await db.query<FormTemplate>(
          'SELECT ' + templates + ' FROM form_templates WHERE clinic_id=$1 AND id=$2 FOR SHARE',
          [clinicId, templateId],
        )
      ).rows[0]
    if (!template || template.version !== templateVersion) throw conflict()
    if (template.spec.clinical) requirePractitioner(req)
    await member(db, clinicId, req.actor.id, template.spec.clinical)
    await activePatient(db, clinicId, patientId)
    let expiration = req.actor.demoUntil ?? null
    if (linkId) {
      const { rows } = await db.query(
        `SELECT l.expires_at FROM family_links l JOIN family_members m ON m.clinic_id=l.clinic_id AND m.link_id=l.id
    WHERE l.clinic_id=$1 AND l.id=$2 AND m.patient_id=$3 AND l.revoked_at IS NULL AND l.expires_at>now()`,
        [clinicId, linkId, patientId],
      )
      if (!rows[0]) throw new HttpError(409, 'L’accès famille a changé. Choisissez un lien actif.')
      expiration = rows[0].expires_at
    }
    const {
      rows: [created],
    } = await db.query(
      `INSERT INTO questionnaires(clinic_id,patient_id,link_id,digest,spec,expires_at)
   VALUES($1,$2,$3,$4,$5,LEAST(now()+$6*interval '1 day',$7::timestamptz)) RETURNING id,expires_at AS "expiresAt"`,
      [clinicId, patientId, linkId, key ? digest(key) : null, template.spec, days, expiration],
    )
    await audit(
      db,
      req.ctx,
      linkId ? 'Questionnaire déposé dans l’espace famille' : 'Lien de questionnaire créé',
      patientId,
    )
    return created
  })
  res.status(201).json({ ...result, key })
})
questionnaireRouter.patch('/forms/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { version, action } = z
    .object({ version: versionSchema, action: z.enum(['review', 'cancel']) })
    .strict()
    .parse(req.body)
  const { clinicId } = req.ctx
  const review = action === 'review'
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const {
      rows: [record],
    } = await db.query(
      `SELECT patient_id,spec,version FROM questionnaires WHERE clinic_id=$1 AND id=$2 FOR UPDATE`,
      [clinicId, id],
    )
    if (!record) throw absent()
    if (record.spec.clinical) requirePractitioner(req)
    if (record.version !== version) throw conflict()
    await activePatient(db, clinicId, record.patient_id)
    const query = review
      ? `UPDATE questionnaires SET reviewed_at=now(),reviewer=$3,version=version+1
     WHERE clinic_id=$1 AND id=$2 AND submitted_at IS NOT NULL AND reviewed_at IS NULL`
      : `UPDATE questionnaires SET cancelled_at=now(),digest=NULL,version=version+1 WHERE clinic_id=$1 AND id=$2 AND submitted_at IS NULL AND cancelled_at IS NULL`
    const result = await db.query(query, review ? [clinicId, id, req.actor.name] : [clinicId, id])
    if (!result.rowCount) throw conflict()
    await audit(db, req.ctx, review ? 'Questionnaire relu' : 'Questionnaire retiré', record.patient_id)
  })
  res.status(204).end()
})
formPublic.post('/view', async (req, res) => {
  const { key } = familyViewSchema.parse(req.body)
  const {
    rows: [form],
  } = await pool.query<PublicForm>(
    `SELECT ${publicFields} FROM questionnaires q
 JOIN patients p ON p.clinic_id=q.clinic_id AND p.id=q.patient_id
 WHERE q.digest=$1 AND q.link_id IS NULL AND ${pending} AND p.archived_at IS NULL`,
    [digest(key)],
  )
  if (!form) throw unavailable()
  res.json(form)
})
const submit = z
  .object({
    key: familyKey,
    id: idSchema,
    via: z.enum(['family', 'direct']),
    demo: z.literal(true),
    answers: answersSchema,
  })
  .strict()
formPublic.post('/submit', async (req, res) => {
  const { key, id, via, answers } = submit.parse(req.body)
  await transaction(async (db) => {
    let clinicId: string,
      linkId: string | null = null
    if (via === 'family') {
      const l = await grant(db, key)
      clinicId = l.clinicId
      linkId = l.id
    } else {
      const {
        rows: [row],
      } = await db.query('SELECT clinic_id FROM questionnaires WHERE digest=$1 AND id=$2', [
        digest(key),
        id,
      ])
      if (!row) throw unavailable()
      clinicId = row.clinic_id
      await scheduleLock(db, clinicId)
    }
    const {
      rows: [record],
    } = await db.query(
      `SELECT q.patient_id,q.spec FROM questionnaires q
    WHERE q.clinic_id=$1 AND q.id=$2 AND ${pending} AND
    (($3::uuid IS NULL AND q.link_id IS NULL AND q.digest=$4) OR
      (q.link_id=$3 AND EXISTS(SELECT 1 FROM family_members m WHERE m.clinic_id=q.clinic_id AND m.link_id=q.link_id AND m.patient_id=q.patient_id))) FOR UPDATE`,
      [clinicId, id, linkId, digest(key)],
    )
    if (!record) throw unavailable()
    await activePatient(db, clinicId, record.patient_id)
    if (!accepts(record.spec, answers))
      throw new HttpError(422, 'Vérifiez les réponses et les champs obligatoires.')
    const update = await db.query(
      `UPDATE questionnaires AS q SET answers=$3,submitted_at=now(),digest=NULL,version=version+1
     WHERE q.clinic_id=$1 AND q.id=$2 AND ${pending}`,
      [clinicId, id, JSON.stringify(answers)],
    )
    if (!update.rowCount) throw unavailable()
    await familyLog(db, clinicId, record.patient_id, 'questionnaire rempli')
  })
  res.json({ ok: true })
})
