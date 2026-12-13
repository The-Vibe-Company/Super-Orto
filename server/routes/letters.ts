import { Router, type Request } from 'express'
import { z } from 'zod'
import type { PoolClient } from 'pg'
import {
  letterSchema,
  letterTemplateSchema,
  letterActionSchema,
  letterEventSchema,
  letterBatchSchema,
  letterUpdates,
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
const metaFields = `status,version,patient_id AS "patientId",contact_id AS "contactId",updated_at AS "updatedAt",
approved_at AS "approvedAt",approved_by AS "approvedBy",delivered_at AS "deliveredAt",answered_at AS "answeredAt",void_reason AS "voidReason",
copy_id AS "copyId",to_char(reply_due,'YYYY-MM-DD') AS "replyDue"`
const fields = 'id,info,' + metaFields
const summaryFields = "id,(info-'body') AS info," + metaFields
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
  const columns = req.query.summary === '1' ? summaryFields : fields
  const { rows } = await pool.query(
    'SELECT ' +
      columns +
      ' FROM letters WHERE clinic_id=$1 AND ($2::uuid IS NULL OR patient_id=$2) ORDER BY updated_at DESC',
    [req.ctx.clinicId, patientId ?? null],
  )
  res.json(rows)
})
letterRouter.get('/letters/:id', async (req, res) => {
  requirePractitioner(req)
  const {
    rows: [row],
  } = await pool.query('SELECT ' + fields + ' FROM letters WHERE clinic_id=$1 AND id=$2', [
    req.ctx.clinicId,
    idSchema.parse(req.params.id),
  ])
  if (!row) throw absent()
  res.json(row)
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

letterRouter.get('/letters/:id/events', async (req, res) => {
  requirePractitioner(req)
  const id = idSchema.parse(req.params.id)
  const { rows } = await pool.query(
    `SELECT e.id,e.kind,to_char(e.happened_on,'YYYY-MM-DD') AS "on",e.channel,e.memo,
    COALESCE(to_char(e.reply_by,'YYYY-MM-DD'),'') AS "replyBy",e.file_id AS "fileId",e.file_title AS "fileTitle",
    e.created_at AS "createdAt",u.name AS actor FROM letter_events e
    LEFT JOIN "user" u ON u.id=e.actor_id WHERE e.clinic_id=$1 AND e.letter_id=$2
    ORDER BY e.created_at DESC,e.id`,
    [req.ctx.clinicId, id],
  )
  res.json(rows)
})
letterRouter.post('/letters/:id/events', async (req, res) => {
  requirePractitioner(req)
  const id = idSchema.parse(req.params.id)
  const event = letterEventSchema.parse(req.body)
  const { clinicId } = req.ctx
  const updated = await transaction(async (db) => {
    const l = await locked(db, req, id, event.version)
    const { kind, on, channel, memo, document, replyBy } = event
    if (
      (kind === 'delivered' && l.status !== 'ready') ||
      (kind !== 'delivered' && l.status !== 'delivered')
    )
      throw conflict()
    const {
      rows: [prev],
    } = await db.query(
      "SELECT to_char(max(happened_on),'YYYY-MM-DD') AS day FROM letter_events WHERE clinic_id=$1 AND letter_id=$2",
      [clinicId, id],
    )
    const after =
      prev.day ||
      (l.deliveredAt ? formatDay(new Date(l.deliveredAt).toISOString(), 'yyyy-LL-dd') : l.info.date)
    if (on < after)
      throw new HttpError(
        422,
        'La date ne peut pas précéder le dernier échange du ' + formatDay(after) + '.',
      )
    let fileTitle = null
    if (document) {
      const {
        rows: [file],
      } = await db.query(
        `SELECT title FROM patient_files WHERE clinic_id=$1 AND patient_id=$2 AND id=$3 AND version=$4
        AND category IN ('Courrier','Compte rendu') AND mime<>'model/stl' FOR SHARE`,
        [clinicId, l.patientId, document.id, document.version],
      )
      if (!file || l.copyId === document.id)
        throw new HttpError(
          409,
          'Choisissez un document reçu dans ce dossier. Vérifiez qu’il est toujours disponible.',
        )
      fileTitle = file.title
    }
    await db.query(
      `INSERT INTO letter_events(clinic_id,patient_id,letter_id,actor_id,kind,happened_on,channel,memo,file_id,file_title,reply_by)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        clinicId,
        l.patientId,
        id,
        req.actor.id,
        kind,
        on,
        channel,
        memo,
        document?.id ?? null,
        fileTitle,
        replyBy || null,
      ],
    )
    const {
      rows: [out],
    } = await db.query(
      `UPDATE letters SET version=version+1,updated_at=now(),
       status=CASE WHEN $3='answered' THEN 'answered' ELSE 'delivered' END,
       delivered_at=CASE WHEN $3='delivered' THEN now() ELSE delivered_at END,
       answered_at=CASE WHEN $3='answered' THEN now() ELSE answered_at END,
       reply_due=COALESCE($4,reply_due)
     WHERE clinic_id=$1 AND id=$2 RETURNING ${fields}`,
      [clinicId, id, kind, replyBy || null],
    )
    await audit(db, req.ctx, 'Courrier · ' + letterUpdates[kind], l.patientId)
    return out
  })
  res.status(201).json(updated)
})

letterRouter.post('/letters/batch', async (req, res) => {
  requirePractitioner(req)
  const { items, action, confirmed, day, channel } = letterBatchSchema.parse(req.body)
  const { clinicId } = req.ctx
  const result = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const { rows } = await db.query<Letter>(
      `SELECT ${action === 'print' ? fields : summaryFields} FROM letters
    WHERE clinic_id=$1 AND id=ANY($2::uuid[]) AND status='ready'
    ORDER BY id FOR UPDATE`,
      [clinicId, items.map((l) => l.id)],
    )
    const byId = new Map(rows.map((l) => [l.id, l]))
    const selected = items.map(({ id, version }) => {
      const l = byId.get(id)
      if (!l || l.version !== version)
        throw new HttpError(
          409,
          'Au moins un courrier a changé. Vérifiez la sélection avant de réessayer.',
        )
      return l
    })
    const patients = [...new Set(selected.map((l) => l.patientId))]
    const valid = await db.query(
      'SELECT id FROM patients WHERE clinic_id=$1 AND id=ANY($2::uuid[]) AND archived_at IS NULL ORDER BY id FOR SHARE',
      [clinicId, patients],
    )
    if (valid.rows.length !== patients.length) throw conflict()
    const count = selected.length
    if (action === 'deliver' && confirmed) {
      if (selected.some((l) => l.info.date > day))
        throw new HttpError(422, 'La remise ne peut pas précéder la date d’un courrier.')
      const ids = selected.map((l) => l.id)
      await db.query(
        `INSERT INTO letter_events(clinic_id,patient_id,letter_id,actor_id,kind,happened_on,channel,memo)
       SELECT clinic_id,patient_id,id,$3,'delivered',$4,$5,'' FROM letters
       WHERE clinic_id=$1 AND id=ANY($2::uuid[])`,
        [clinicId, ids, req.actor.id, day, channel],
      )
      await db.query(
        "UPDATE letters SET version=version+1,status='delivered',delivered_at=now(),updated_at=now() WHERE clinic_id=$1 AND id=ANY($2::uuid[])",
        [clinicId, ids],
      )
      await db.query(
        "INSERT INTO events(clinic_id,actor_id,action,patient_id) SELECT $1,$2,'Remise groupée de courriers',unnest($3::uuid[])",
        [clinicId, req.actor.id, patients],
      )
      await audit(db, req.ctx, 'Remise de courriers · ' + count)
      return { count }
    }
    if (action === 'labels') {
      await audit(db, req.ctx, 'Préparation des étiquettes de courrier · ' + count)
      return { labels: selected.map((l) => l.info.recipient) }
    }
    await audit(db, req.ctx, 'Préparation du PDF de courriers · ' + count)
    return { letters: selected }
  })
  res.json(result)
})
