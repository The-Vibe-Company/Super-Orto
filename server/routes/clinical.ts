import { logProgress } from './treatment.ts'
import { Router } from 'express'
import type { PoolClient } from 'pg'
import { pool, transaction } from '../db.ts'
import { absent, audit, conflict, HttpError, requireOwner, requirePractitioner } from '../http.ts'
import { idSchema, profileSchema } from '../../shared/models.ts'
import { taskSchema } from '../../shared/planning.ts'
import { chartSchema, sessionSchema, templateSchema, type ChartInput } from '../../shared/clinical.ts'
import { formatDay } from '../../shared/dates.ts'
import { activePatient } from './patients.ts'
import { insertTask, scheduleLock } from './planning.ts'

export const clinicalRouter = Router({ mergeParams: true })
clinicalRouter.get('/patients/:id/chart', async (req, res) => {
  requirePractitioner(req)
  const id = idSchema.parse(req.params.id)
  const { rows } = await pool.query(
    `SELECT c.id,c.teeth,c.version,c.marking,c.detail,c.created_at AS "createdAt",u.name AS author
    FROM chart_entries c LEFT JOIN "user" u ON u.id=c.author_id WHERE clinic_id=$1 AND patient_id=$2 ORDER BY version DESC`,
    [req.ctx.clinicId, id],
  )
  res.json(rows)
})
export async function insertChartEntry(
  db: PoolClient,
  clinicId: string,
  id: string,
  author: string,
  input: ChartInput,
) {
  await db.query(
    'INSERT INTO chart_entries(clinic_id,patient_id,author_id,version,teeth,marking,detail) VALUES($1,$2,$3,$4,$5,$6,$7)',
    [clinicId, id, author, input.version + 1, input.teeth, input.marking, input.detail],
  )
}
clinicalRouter.post('/patients/:id/chart', async (req, res) => {
  requirePractitioner(req)
  const id = idSchema.parse(req.params.id)
  const { clinicId } = req.ctx
  const input = chartSchema.parse(req.body)
  await transaction(async (db) => {
    await activePatient(db, clinicId, id)
    const result = await db.query(
      'SELECT COALESCE(max(version),0) AS v FROM chart_entries WHERE clinic_id=$1 AND patient_id=$2',
      [clinicId, id],
    )
    if (result.rows[0].v !== input.version) throw conflict()
    await insertChartEntry(db, clinicId, id, req.actor.id, input)
    await audit(db, req.ctx, 'Schéma dentaire mis à jour', id)
  })
  res.status(201).json({ ok: true })
})
clinicalRouter.get('/note-templates', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id,name,title,category,body FROM note_templates WHERE clinic_id=$1 AND
    ($2::boolean OR category IN ('Appel','Administratif')) ORDER BY name`,
    [req.ctx.clinicId, req.ctx.role !== 'assistant'],
  )
  res.json(rows)
})
clinicalRouter.post('/note-templates', async (req, res) => {
  requirePractitioner(req)
  const t = templateSchema.parse(req.body)
  await transaction(async (db) => {
    const { rows } = await db.query('SELECT count(*)::int AS n FROM note_templates WHERE clinic_id=$1', [
      req.ctx.clinicId,
    ])
    if (rows[0].n >= 100) throw new HttpError(422, 'Limite de 100 modèles par cabinet atteinte.')
    const result = await db.query(
      'INSERT INTO note_templates(clinic_id,name,category,title,body) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
      [req.ctx.clinicId, t.name, t.category, t.title, t.body],
    )
    if (!result.rowCount) throw new HttpError(409, 'Ce nom de modèle est déjà utilisé.')
    await audit(db, req.ctx, 'Modèle de note ajouté')
  })
  res.status(201).json({ ok: true })
})
clinicalRouter.delete('/note-templates/:id', async (req, res) => {
  requireOwner(req)
  await transaction(async (db) => {
    const result = await db.query('DELETE FROM note_templates WHERE clinic_id=$1 AND id=$2', [
      req.ctx.clinicId,
      idSchema.parse(req.params.id),
    ])
    if (!result.rowCount) throw absent()
    await audit(db, req.ctx, 'Modèle de note retiré')
  })
  res.json({ ok: true })
})
clinicalRouter.post('/patients/:id/session', async (req, res) => {
  requirePractitioner(req)
  const { clinicId } = req.ctx
  const id = idSchema.parse(req.params.id)
  const input = sessionSchema.parse(req.body)
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    const { rows } = await db.query(
      'SELECT version,profile,archived_at FROM patients WHERE clinic_id=$1 AND id=$2 FOR UPDATE',
      [clinicId, id],
    )
    const current = rows[0]
    if (!current) throw absent()
    if (current.version !== input.version || current.archived_at) throw conflict()
    if (input.nextCheck && input.nextCheck !== current.profile.nextCheck && input.nextCheck < input.date)
      throw new HttpError(422, 'La date de contrôle précède la séance.')
    const updated = profileSchema.parse({
      ...current.profile,
      step: input.step,
      nextCheck: input.nextCheck,
    })
    if (input.visit) {
      const finished = await db.query(
        `UPDATE visits SET status='done',version=version+1,ended_at=now(),updated_at=now()
        WHERE clinic_id=$1 AND patient_id=$2 AND id=$3 AND version=$4 AND day=$5 AND status='seated'`,
        [clinicId, id, input.visit.id, input.visit.version, input.date],
      )
      if (!finished.rowCount) throw conflict()
      await audit(db, req.ctx, 'Rendez-vous · Terminé', id)
    }
    const label = updated.appliance === 'Aligneurs' ? 'Aligneur' : 'Étape'
    const body = [
      input.performed,
      input.observations && 'Observations\n' + input.observations,
      updated.total > 0 && label + ' ' + updated.step + ' sur ' + updated.total,
      input.next && 'Prochaine séance\n' + input.next,
      input.nextCheck && 'Contrôle à prévoir le ' + formatDay(input.nextCheck),
    ]
      .filter(Boolean)
      .join('\n\n')
    await db.query(
      `INSERT INTO notes(clinic_id,patient_id,author_id,title,body,category,date) VALUES ($1,$2,$3,$4,$5,'Séance',$6)`,
      [clinicId, id, req.actor.id, 'Suivi du ' + formatDay(input.date), body, input.date],
    )
    await db.query(
      'UPDATE patients SET profile=$3,version=version+1,updated_at=now() WHERE clinic_id=$1 AND id=$2',
      [clinicId, id, updated],
    )
    await logProgress(db, req.ctx, id, updated, 'Fiche de séance', input.date)
    if (input.task) {
      await insertTask(
        db,
        clinicId,
        taskSchema.parse({ ...input.task, patientId: id, category: 'Rappel' }),
      )
      await audit(db, req.ctx, 'Rappel créé après la séance', id)
    }
    await audit(db, req.ctx, 'Fiche de séance enregistrée', id)
  })
  res.status(201).json({ ok: true })
})
