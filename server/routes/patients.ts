import { onPatientRemoval } from '../households.ts'
import { readContact } from './directory.ts'
import { logProgress } from './treatment.ts'
import { hasTreatmentChanged } from '../../shared/treatment.ts'
import { today } from '../../shared/dates.ts'
import { Router, type Request } from 'express'
import { z } from 'zod'
import type { PoolClient } from 'pg'
import { pool, transaction } from '../db.ts'
import { absent, audit, conflict, HttpError, requireOwner, requirePractitioner } from '../http.ts'
import {
  idSchema,
  noteSchema,
  profileSchema,
  versionSchema,
  type Profile,
  type Patient,
  type Role,
} from '../../shared/models.ts'

// The demo lets owners remove data. Reopen affected days explicitly so an old cash summary cannot outlive its receipts.
export async function reopenAfterDeletion(db: PoolClient, ctx: Request['ctx'], patientId?: string) {
  await onPatientRemoval(db, ctx.clinicId, patientId ?? null, true)
  const cleared = await db.query(
    `DELETE FROM deposits d WHERE d.clinic_id=$1 AND EXISTS(
    SELECT 1 FROM deposit_items i
      JOIN receipts r ON r.id=i.receipt_id AND r.clinic_id=i.clinic_id
      JOIN patients p ON p.clinic_id=r.clinic_id AND p.id=r.patient_id
      WHERE i.clinic_id=$1 AND i.deposit_id=d.id AND
        (CASE WHEN $2::uuid IS NULL THEN p.is_example ELSE r.patient_id=$2 END)
  )`,
    [ctx.clinicId, patientId ?? null],
  )
  if (cleared.rowCount)
    await audit(db, ctx, 'Remises de démonstration retirées après effacement · ' + cleared.rowCount)
  const reopened = await db.query(
    `UPDATE cash_closures c SET reopened_at=now()
    WHERE c.clinic_id=$1 AND c.reopened_at IS NULL AND EXISTS (
      SELECT 1 FROM receipts r JOIN patients p ON p.clinic_id=r.clinic_id AND p.id=r.patient_id
      WHERE r.clinic_id=$1 AND r.paid_on=c.day AND
        (CASE WHEN $2::uuid IS NULL THEN p.is_example ELSE r.patient_id=$2 END)
    )`,
    [ctx.clinicId, patientId ?? null],
  )
  if (reopened.rowCount)
    await audit(db, ctx, 'Caisses de démonstration rouvertes après effacement · ' + reopened.rowCount)
}
export const patientsRouter = Router({ mergeParams: true })
const fields = `id,number,source_ref AS "sourceRef",import_id AS "importId",profile,version,referrer_id AS "referrerId",is_example AS "isExample",archived_at AS "archivedAt",
  created_at AS "createdAt",updated_at AS "updatedAt"`
const hidden = ['alert', 'plan', 'goals'] as const
const clinicalKeys = [
  'stage',
  'appliance',
  'startDate',
  'endDate',
  'nextCheck',
  'step',
  'total',
] as const
function patient(row: Record<string, unknown> & { profile: Profile }, role: Role): Patient {
  const { profile, ...data } = row
  const result = { ...data, ...profile, portrait: profile.portrait ?? 0 } as Patient
  if (role === 'assistant') for (const key of hidden) result[key] = ''
  return result
}
export async function activePatient(db: PoolClient, clinicId: string, id: string) {
  const { rows } = await db.query(
    'SELECT archived_at FROM patients WHERE clinic_id=$1 AND id=$2 FOR UPDATE',
    [clinicId, id],
  )
  if (!rows[0]) throw absent()
  if (rows[0].archived_at) throw new HttpError(409, 'Restaurez le dossier avant de le modifier.')
}
export async function insertPatient(
  db: PoolClient,
  clinicId: string,
  profile: Profile,
  example = false,
  referrerId: string | null = null,
): Promise<Patient> {
  const { rows } = await db.query(
    `WITH serial AS (UPDATE clinics SET next_number=next_number+1 WHERE id=$1 RETURNING next_number-1 AS n)
    INSERT INTO patients(clinic_id,profile,number,is_example,referrer_id) SELECT $1,$2,n,$3,$4 FROM serial RETURNING ${fields}`,
    [clinicId, profile, example, referrerId],
  )
  return patient(rows[0], 'owner')
}
patientsRouter.get('/patients', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id,number,source_ref AS "sourceRef",import_id AS "importId",version,referrer_id AS "referrerId",is_example AS "isExample",archived_at AS "archivedAt",
    created_at AS "createdAt",updated_at AS "updatedAt",
    COALESCE((profile->>'portrait')::int,0) AS portrait,
    profile->>'firstName' AS "firstName",profile->>'lastName' AS "lastName",
    profile->>'birthDate' AS "birthDate",profile->>'phone' AS phone,profile->>'email' AS email,
    profile->>'guardianName' AS "guardianName",profile->>'guardianPhone' AS "guardianPhone",
    profile->>'stage' AS stage,profile->>'city' AS city,profile->>'appliance' AS appliance,
    profile->>'nextCheck' AS "nextCheck",
    (SELECT jsonb_build_object('id',e.id,'createdAt',e.created_at,'outcome',e.outcome,
      'resumeOn',CASE WHEN e.stage=p.profile->>'stage' AND e.next_check=coalesce(p.profile->>'nextCheck','')
      AND e.resume_on IS NOT NULL AND NOT EXISTS(SELECT 1 FROM visits v WHERE v.clinic_id=p.clinic_id AND v.patient_id=p.id AND v.updated_at>e.created_at)
      THEN to_char(e.resume_on,'YYYY-MM-DD') END)
      FROM contact_events e WHERE e.clinic_id=p.clinic_id AND e.patient_id=p.id ORDER BY e.created_at DESC LIMIT 1) AS "lastCall"
    FROM patients p WHERE clinic_id=$1 ORDER BY updated_at DESC,number DESC`,
    [req.ctx.clinicId],
  )
  res.json(rows)
})
patientsRouter.post('/patients', async (req, res) => {
  const { referrerId, ...profile } = z
    .object({ referrerId: idSchema.nullable().optional() })
    .passthrough()
    .parse(req.body)
  const data = profileSchema.parse(profile)
  if (req.ctx.role === 'assistant') {
    const defaults = profileSchema.parse({ firstName: data.firstName, lastName: data.lastName })
    if ([...hidden, ...clinicalKeys].some((k) => data[k] !== defaults[k])) requirePractitioner(req)
  }
  const created = await transaction(async (db) => {
    if (referrerId) {
      await db.query('SELECT id FROM clinics WHERE id=$1 FOR UPDATE', [req.ctx.clinicId])
      data.referrer = (await readContact(db, req.ctx.clinicId, referrerId)).name
    }
    const p = await insertPatient(db, req.ctx.clinicId, data, false, referrerId ?? null)
    if (data.total > 0 || data.startDate) await logProgress(db, req.ctx, p.id, data, 'Début du suivi')
    await audit(db, req.ctx, 'Dossier créé', p.id)
    return p
  })
  res.status(201).json(created)
})
patientsRouter.get('/patients/:id', async (req, res) => {
  const values = [req.ctx.clinicId, idSchema.parse(req.params.id)]
  const { rows } = await pool.query(
    'SELECT ' + fields + ' FROM patients WHERE clinic_id=$1 AND id=$2',
    values,
  )
  if (!rows[0]) throw absent()
  const [notes, activity] = await Promise.all([
    pool.query(
      `SELECT n.id,n.title,n.body,n.category,to_char(n.date,'YYYY-MM-DD') as date,
      CASE WHEN n.import_id IS NOT NULL THEN concat_ws(' · ','Import CSV',n.source_author) ELSE u.name END AS author,n.created_at AS "createdAt"
      FROM notes n LEFT JOIN "user" u ON u.id=n.author_id WHERE clinic_id=$1 AND patient_id=$2
      AND ($3::boolean OR category IN ('Appel','Administratif')) ORDER BY n.date DESC,n.created_at DESC`,
      [...values, req.ctx.role !== 'assistant'],
    ),
    pool.query(
      `SELECT e.id,e.action,e.created_at AS "createdAt",u.name AS actor,e.patient_id AS "patientId"
      FROM events e LEFT JOIN "user" u ON u.id=e.actor_id WHERE clinic_id=$1 AND patient_id=$2 ORDER BY e.id DESC LIMIT 100`,
      values,
    ),
  ])
  res.json({ patient: patient(rows[0], req.ctx.role), notes: notes.rows, activity: activity.rows })
})
patientsRouter.put('/patients/:id', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { profile, version, referrerId } = z
    .object({
      profile: profileSchema,
      version: versionSchema,
      referrerId: idSchema.nullable().optional(),
    })
    .parse(req.body)
  const updated = await transaction(async (db) => {
    await db.query('SELECT id FROM clinics WHERE id=$1 FOR UPDATE', [req.ctx.clinicId])
    const { rows } = await db.query(
      'SELECT profile,archived_at,version,referrer_id FROM patients WHERE clinic_id=$1 AND id=$2 FOR UPDATE',
      [req.ctx.clinicId, id],
    )
    const current = rows[0]
    if (!current) throw absent()
    if (current.version !== version || current.archived_at) throw conflict()
    const attached =
      referrerId === undefined
        ? profile.referrer === current.profile.referrer
          ? current.referrer_id
          : null
        : referrerId
    if (attached)
      profile.referrer = (
        await readContact(db, req.ctx.clinicId, attached, attached === current.referrer_id)
      ).name
    if (req.ctx.role === 'assistant') {
      if (clinicalKeys.some((key) => current.profile[key] !== profile[key])) requirePractitioner(req)
      for (const key of hidden) profile[key] = current.profile[key]
    }
    const result = await db.query(
      `UPDATE patients SET profile=$3,referrer_id=$4,version=version+1,updated_at=now()
      WHERE clinic_id=$1 AND id=$2 RETURNING ${fields}`,
      [req.ctx.clinicId, id, profile, attached],
    )
    if (hasTreatmentChanged(current.profile, profile))
      await logProgress(db, req.ctx, id, profile, 'Dossier')
    await audit(
      db,
      req.ctx,
      current.profile.stage !== profile.stage ? 'Étape de traitement modifiée' : 'Dossier mis à jour',
      id,
    )
    return patient(result.rows[0], req.ctx.role)
  })
  res.json(updated)
})
patientsRouter.patch('/patients/:id/archive', async (req, res) => {
  requirePractitioner(req)
  const id = idSchema.parse(req.params.id)
  const { archived, version } = z
    .object({ archived: z.boolean(), version: versionSchema })
    .parse(req.body)
  await transaction(async (db) => {
    await db.query('SELECT id FROM clinics WHERE id=$1 FOR UPDATE', [req.ctx.clinicId])
    const result = await db.query(
      `UPDATE patients SET archived_at=CASE WHEN $3 THEN now() ELSE NULL END,updated_at=now(),version=version+1
      WHERE clinic_id=$1 AND id=$2 AND version=$4 AND (archived_at IS NULL)=$3`,
      [req.ctx.clinicId, id, archived, version],
    )
    if (!result.rowCount) throw conflict()
    if (archived) {
      await onPatientRemoval(db, req.ctx.clinicId, id, false)
      await db.query(
        'UPDATE questionnaires SET cancelled_at=now(),digest=NULL,version=version+1 WHERE clinic_id=$1 AND patient_id=$2 AND submitted_at IS NULL AND cancelled_at IS NULL',
        [req.ctx.clinicId, id],
      )
      await db.query(
        "UPDATE family_requests SET state='superseded',answered_at=now() WHERE clinic_id=$1 AND patient_id=$2 AND state='pending'",
        [req.ctx.clinicId, id],
      )
      await db.query('DELETE FROM family_members WHERE clinic_id=$1 AND patient_id=$2', [
        req.ctx.clinicId,
        id,
      ])
      const open = await db.query(
        "SELECT id FROM visits WHERE clinic_id=$1 AND patient_id=$2 AND day >= $3 AND status NOT IN ('cancelled','missed','done') LIMIT 1",
        [req.ctx.clinicId, id, today()],
      )
      if (open.rowCount)
        throw new HttpError(
          409,
          'Terminez ou annulez les rendez-vous en cours et à venir avant d’archiver ce dossier.',
        )
    }
    await audit(db, req.ctx, archived ? 'Dossier archivé' : 'Dossier restauré', id)
  })
  res.json({ ok: true })
})
patientsRouter.delete('/patients/:id', async (req, res) => {
  requireOwner(req)
  const id = idSchema.parse(req.params.id)
  const version = versionSchema.parse(req.body.version)
  await transaction(async (db) => {
    await db.query('SELECT id FROM clinics WHERE id=$1 FOR UPDATE', [req.ctx.clinicId])
    await reopenAfterDeletion(db, req.ctx, id)
    const result = await db.query(
      'DELETE FROM patients WHERE clinic_id=$1 AND id=$2 AND version=$3 AND archived_at IS NOT NULL',
      [req.ctx.clinicId, id, version],
    )
    if (!result.rowCount) throw conflict()
    await audit(db, req.ctx, 'Dossier archivé supprimé')
  })
  res.json({ ok: true })
})
patientsRouter.post('/patients/:id/notes', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const data = noteSchema.parse(req.body)
  if (!['Appel', 'Administratif'].includes(data.category)) requirePractitioner(req)
  await transaction(async (db) => {
    await activePatient(db, req.ctx.clinicId, id)
    await db.query(
      `INSERT INTO notes(clinic_id,patient_id,author_id,title,body,category,date) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [req.ctx.clinicId, id, req.actor.id, data.title, data.body, data.category, data.date],
    )
    await audit(db, req.ctx, 'Note ajoutée', id)
  })
  res.status(201).json({ ok: true })
})
