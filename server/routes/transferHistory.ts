import { Router } from 'express'
import type { PoolClient } from 'pg'
import { pool, transaction } from '../db.ts'
import { absent, audit, HttpError, requireOwner, type Context } from '../http.ts'
import { idSchema } from '../../shared/models.ts'
import type { ImportedOriginal } from '../../shared/documentImport.ts'
import {
  calendarReview,
  matcher,
  noteReview,
  notesUpload,
  visitsUpload,
  type HistoryRow,
  type Identifiers,
  type Occupied,
} from '../../shared/historyImport.ts'
import { beginImport } from './transfer.ts'
import { calendarLock, scheduleLock } from './planning.ts'

export const transferHistoryRouter = Router({ mergeParams: true })
const lineError = (line: number, message: string) =>
  new HttpError(409, 'Ligne ' + line + ' · ' + message + ' Aucune ligne enregistrée.')

// The same resolver runs during preview and under the cabinet lock at commit.
// A renamed, archived or newly ambiguous dossier must be reviewed again.
export async function checkPeople(
  db: PoolClient,
  clinicId: string,
  batch: (HistoryRow | ImportedOriginal)[],
) {
  const includeNames = batch.some((r) => !r.key.sourceRef && !r.key.number)
  const { rows } = await db.query<Identifiers>(
    `SELECT id,version,number,archived_at AS "archivedAt",source_ref AS "sourceRef",
      profile->>'firstName' AS "firstName",profile->>'lastName' AS "lastName",
      coalesce(profile->>'birthDate','') AS "birthDate"
      FROM patients WHERE clinic_id=$1 AND ($2::boolean OR id=ANY($3::uuid[]))
      ORDER BY id FOR SHARE`,
    [clinicId, includeNames, batch.map((r) => r.patientId)],
  )
  const find = matcher(rows)
  for (const row of batch) {
    const { patient } = find(row.key)
    if (!patient || patient.id !== row.patientId || patient.version !== row.version)
      throw lineError(
        row.line,
        'Le dossier ou sa référence a changé. Actualisez la liste et vérifiez la correspondance.',
      )
    const date = 'note' in row ? row.note.date : 'slot' in row ? row.slot.day : row.meta.date
    if (patient.birthDate && date < patient.birthDate)
      throw lineError(row.line, 'La date précède la naissance du patient.')
  }
}

export async function logHistory(
  db: PoolClient,
  ctx: Context,
  batch: (HistoryRow | ImportedOriginal)[],
  kind: 'Notes' | 'Rendez-vous' | 'Documents',
) {
  const patients = [...new Set(batch.map((r) => r.patientId))]
  await db.query(
    'INSERT INTO events(clinic_id,actor_id,action,patient_id) SELECT $1,$2,$3,unnest($4::uuid[])',
    [ctx.clinicId, ctx.user.id, kind === 'Notes' ? 'Notes importées' : kind + ' importés', patients],
  )
  await audit(
    db,
    ctx,
    (kind === 'Documents' ? 'Import · ' : 'Import CSV · ') +
      kind +
      ' · ' +
      batch.length +
      ' sur ' +
      patients.length +
      ' dossier(s)',
  )
}
const noteColumns = 'line int, patient uuid, title text, body text, category text, day date, author text'
transferHistoryRouter.post('/transfer/import/notes', async (req, res) => {
  requireOwner(req)
  const { rows } = notesUpload.parse(req.body)
  const { clinicId } = req.ctx
  const verify = noteReview()
  for (const r of rows) {
    const problem = verify(r)
    if (problem) throw lineError(r.line, problem + '.')
  }
  const data = JSON.stringify(
    rows.map((r) => ({
      line: r.line,
      patient: r.patientId,
      day: r.note.date,
      category: r.note.category,
      title: r.note.title,
      body: r.note.body,
      author: r.sourceAuthor,
    })),
  )
  const result = await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    await checkPeople(db, clinicId, rows)
    const existing = await db.query(
      `SELECT r.line FROM jsonb_to_recordset($2::jsonb) AS r(${noteColumns})
       WHERE EXISTS(SELECT 1 FROM notes n WHERE n.clinic_id=$1 AND n.patient_id=r.patient
       AND n.date=r.day AND n.title=r.title AND n.category=r.category AND n.body=r.body)`,
      [clinicId, data],
    )
    if (existing.rowCount) return { duplicateLines: existing.rows.map((r) => r.line) }
    const importId = await beginImport(db, req.ctx, 'notes', rows.length)
    await db.query(
      `INSERT INTO notes(clinic_id,patient_id,title,body,category,date,source_author,import_id)
       SELECT $1,r.patient,r.title,r.body,r.category,r.day,nullif(r.author,''),$3
       FROM jsonb_to_recordset($2::jsonb) AS r(${noteColumns})`,
      [clinicId, data, importId],
    )
    await logHistory(db, req.ctx, rows, 'Notes')
    return { importId, count: rows.length }
  })
  if (result.duplicateLines) {
    res.status(409).json({
      error:
        'Certaines notes sont déjà présentes. Rien n’a été enregistré. Vérifiez les lignes signalées.',
      duplicateLines: result.duplicateLines,
    })
    return
  }
  res.status(201).json(result)
})
transferHistoryRouter.post('/transfer/import/visits', async (req, res) => {
  requireOwner(req)
  const { rows } = visitsUpload.parse(req.body)
  const { clinicId } = req.ctx
  const result = await transaction(async (db) => {
    const settings = await calendarLock(db, clinicId)
    await checkPeople(db, clinicId, rows)
    const staff = await db.query(
      "SELECT user_id FROM clinic_members WHERE clinic_id=$1 AND role IN ('owner','practitioner') FOR SHARE",
      [clinicId],
    )
    const practitioners = new Set(staff.rows.map((r) => r.user_id))
    const events = await db.query<Occupied>(
      `SELECT patient_id AS "patientId",practitioner_id AS "practitionerId",to_char(day,'YYYY-MM-DD') AS day,
       minute,length,passages,chair,kind,status FROM visits WHERE clinic_id=$1 AND day=ANY($2::date[])`,
      [clinicId, [...new Set(rows.map((r) => r.slot.day))]],
    )
    const review = calendarReview(events.rows, settings)
    for (const row of rows) {
      if (row.slot.practitionerId && !practitioners.has(row.slot.practitionerId))
        throw lineError(row.line, 'Praticien indisponible.')
      const problem = review(row)
      if (problem) throw lineError(row.line, problem.replace(/\.$/, '') + '.')
    }
    const importId = await beginImport(db, req.ctx, 'visits', rows.length)
    // Historical statuses carry no fabricated arrival, chair time or end timestamp.
    await db.query(
      `INSERT INTO visits(clinic_id,patient_id,practitioner_id,day,minute,length,chair,kind,remark,status,import_id,passages)
       SELECT $1,r."patientId",r."practitionerId",r.day,r.minute,r.length,r.chair,r.kind,r.remark,r.status,$3,r.passages
       FROM jsonb_to_recordset($2::jsonb) AS r("patientId" uuid,"practitionerId" text,day date,
          minute smallint,length smallint,chair smallint,kind text,remark text,status text,passages jsonb)`,
      [clinicId, JSON.stringify(rows.map((r) => ({ ...r.slot, status: r.status }))), importId],
    )
    await logHistory(db, req.ctx, rows, 'Rendez-vous')
    return { count: rows.length, importId }
  })
  res.status(201).json(result)
})
transferHistoryRouter.get('/transfer/runs/:id', async (req, res) => {
  requireOwner(req)
  const params = [req.ctx.clinicId, idSchema.parse(req.params.id)]
  const {
    rows: [run],
  } = await pool.query(
    "SELECT kind FROM import_runs WHERE clinic_id=$1 AND id=$2 AND kind IN ('notes','visits','files')",
    params,
  )
  if (!run) throw absent()
  const { rows } = await pool.query(
    run.kind === 'files'
      ? `SELECT id,patient_id AS "patientId",to_char(file_date,'YYYY-MM-DD') AS day,
       category||' · '||title AS kind,null AS minute,null AS status,null AS "sourceAuthor"
       FROM patient_files WHERE clinic_id=$1 AND import_id=$2 ORDER BY file_date DESC,id`
      : run.kind === 'notes'
        ? `SELECT id,patient_id AS "patientId",to_char(date,'YYYY-MM-DD') AS day,category AS kind,null AS minute,
     null AS status,source_author AS "sourceAuthor" FROM notes WHERE clinic_id=$1 AND import_id=$2 ORDER BY date DESC,id`
        : `SELECT id,patient_id AS "patientId",to_char(day,'YYYY-MM-DD') AS day,kind,minute,status,null AS "sourceAuthor"
     FROM visits WHERE clinic_id=$1 AND import_id=$2 ORDER BY day DESC,minute,id`,
    params,
  )
  res.json(rows)
})
