import { Router } from 'express'
import type { PoolClient } from 'pg'
import { transaction } from '../db.ts'
import { audit, conflict, HttpError } from '../http.ts'
import { scheduleLock } from './planning.ts'
import { activePatient } from './patients.ts'
import { idSchema } from '../../shared/models.ts'
import { at, today } from '../../shared/dates.ts'
import { currentMinute } from '../../shared/planning.ts'
import type { Due } from '../../shared/finance.ts'
import {
  overdue,
  reminderActions,
  reminderRows,
  reminderSchema,
  ruleSchema,
  subjects,
  type ReminderDesk,
  type ReminderEvent,
  type ReminderRule,
  type Target,
} from '../../shared/reminders.ts'
export const remindersRouter = Router({ mergeParams: true })
type FinancialRow = {
  source: string
  patientId: string
  patientVersion: number
  version: number
  number: number
  status: 'sent' | 'accepted'
  schedule: Due[]
  paid: number
  issued: string
}

// Work from a common snapshot for the desk and for each recheck under the clinic lock.
// Only the amount already overdue is handed to the desk, without line items, memos or payment details.
async function reminderDesk(
  db: PoolClient,
  clinicId: string,
  patient: string | null,
  source: string | null = null,
): Promise<ReminderDesk> {
  const day = today()
  const common = [clinicId, patient, source]
  const visits = await db.query<Target>(
    `SELECT v.id AS source,v.version,v.patient_id AS "patientId",p.version AS "patientVersion",
    'visit' AS kind,to_char(v.day,'YYYY-MM-DD') AS day,v.minute,NULL AS number,NULL AS amount
    FROM visits v JOIN patients p ON p.clinic_id=v.clinic_id AND p.id=v.patient_id
    WHERE v.clinic_id=$1 AND ($2::uuid IS NULL OR v.patient_id=$2) AND ($3::uuid IS NULL OR v.id=$3)
    AND p.archived_at IS NULL AND v.status='scheduled' AND v.day BETWEEN $4 AND $5 AND (v.day>$4 OR v.minute>$6)
    AND NOT EXISTS(SELECT 1 FROM family_requests r WHERE r.clinic_id=v.clinic_id AND r.visit_id=v.id AND r.state='pending')
    ORDER BY v.day,v.minute,v.id`,
    [...common, day, at(day).plus({ days: 30 }).toISODate(), currentMinute()],
  )
  const quotes = await db.query<FinancialRow>(
    `SELECT q.id AS source,q.version,q.patient_id AS "patientId",p.version AS "patientVersion",
    q.number,q.status,q.schedule,to_char(q.issued_on,'YYYY-MM-DD') AS issued,
    coalesce((SELECT sum(r.amount) FROM receipts r WHERE r.clinic_id=q.clinic_id AND r.quote_id=q.id),0)::int AS paid
    FROM quotes q JOIN patients p ON p.clinic_id=q.clinic_id AND p.id=q.patient_id
    WHERE q.clinic_id=$1 AND ($2::uuid IS NULL OR q.patient_id=$2) AND ($3::uuid IS NULL OR q.id=$3)
      AND p.archived_at IS NULL AND q.status IN ('accepted','sent') AND q.issued_on<=$4 ORDER BY q.issued_on,q.number`,
    [...common, day],
  )
  const finance: Target[] = []
  for (const { schedule, paid, issued, status, ...base } of quotes.rows) {
    if (status === 'sent')
      finance.push({ ...base, kind: 'quote', day: issued, amount: null, minute: null })
    else {
      const missing = overdue(schedule, paid, day)
      if (missing) finance.push({ ...base, kind: 'debt', minute: null, ...missing })
    }
  }
  finance.sort((a, b) => (a.kind === b.kind ? a.day.localeCompare(b.day) : a.kind === 'debt' ? -1 : 1))
  const rules = await db.query<ReminderRule>(
    `SELECT patient_id AS "patientId",version,paused FROM reminder_rules
    WHERE clinic_id=$1 AND ($2::uuid IS NULL OR patient_id=$2)`,
    [clinicId, patient],
  )
  const events = await db.query<ReminderEvent>(
    `SELECT e.id,e.kind,e.patient_id AS "patientId",coalesce(e.visit_id,e.quote_id) AS source,
    e.source_version AS version,e.rule_version AS "ruleVersion",e.action,e.channel,e.recipient,e.link_id AS "linkId",
    (l.id IS NOT NULL AND l.revoked_at IS NULL AND l.expires_at>now()) AS "linkActive",
    to_char(e.event_day,'YYYY-MM-DD') AS day,e.minute,e.quote_number AS number,e.amount,
    to_char(e.next_on,'YYYY-MM-DD') AS next,e.created_at AS "createdAt",u.name AS author
    FROM reminder_events e LEFT JOIN "user" u ON u.id=e.author_id
    LEFT JOIN family_links l ON l.clinic_id=e.clinic_id AND l.id=e.link_id
    WHERE e.clinic_id=$1 AND ($2::uuid IS NULL OR e.patient_id=$2) AND ($3::uuid IS NULL OR e.visit_id=$3 OR e.quote_id=$3)
    ORDER BY e.seq DESC`,
    common,
  )
  return { targets: [...visits.rows, ...finance], rules: rules.rows, events: events.rows }
}

remindersRouter.get('/reminders', async (req, res) => {
  const patient = req.query.patient ? idSchema.parse(req.query.patient) : null
  res.json(
    await transaction(async (db) => {
      await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
      return reminderDesk(db, req.ctx.clinicId, patient)
    }),
  )
})

remindersRouter.put('/patients/:id/reminder-rule', async (req, res) => {
  const patientId = idSchema.parse(req.params.id)
  const { clinicId } = req.ctx
  const { paused, version, patientVersion } = ruleSchema.parse(req.body)
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    await activePatient(db, clinicId, patientId)
    const result = await db.query(
      `INSERT INTO reminder_rules(clinic_id,patient_id,paused,author_id)
      SELECT p.clinic_id,p.id,$3,$4 FROM patients p LEFT JOIN reminder_rules r ON r.clinic_id=p.clinic_id AND r.patient_id=p.id
      WHERE p.clinic_id=$1 AND p.id=$2 AND p.version=$5 AND coalesce(r.version,0)=$6 AND coalesce(r.paused,false)<>$3
      ON CONFLICT(clinic_id,patient_id) DO UPDATE SET paused=$3,version=reminder_rules.version+1,author_id=$4,updated_at=now()`,
      [clinicId, patientId, paused, req.actor.id, patientVersion, version],
    )
    if (!result.rowCount) throw conflict()
    await audit(
      db,
      req.ctx,
      paused ? 'Relances du dossier suspendues' : 'Relances du dossier réactivées',
      patientId,
    )
  })
  res.json({ ok: true })
})
remindersRouter.post('/reminders', async (req, res) => {
  const data = reminderSchema.parse(req.body)
  const { clinicId } = req.ctx
  const { patientId, source, kind, decision: d } = data
  await transaction(async (db) => {
    await scheduleLock(db, clinicId)
    await activePatient(db, clinicId, patientId)
    const desk = await reminderDesk(db, clinicId, patientId, source)
    const current = reminderRows(desk, today()).find((row) => row.kind === kind && row.source === source)
    if (
      !current ||
      current.version !== data.version ||
      current.patientVersion !== data.patientVersion ||
      current.day !== data.day ||
      current.amount !== data.amount ||
      current.ruleVersion !== data.ruleVersion ||
      (current.previous?.id ?? null) !== data.previous
    )
      throw conflict()
    if (current.state === 'paused')
      throw new HttpError(409, 'Les relances sont suspendues pour ce dossier.')
    if ((d.action === 'reopen') === (current.state === 'ready')) throw conflict()
    const next = 'next' in d ? d.next : null
    if (next && kind === 'visit' && next > current.day)
      throw new HttpError(422, 'La relance doit précéder le rendez-vous.')
    if (d.action === 'portal') {
      if (kind !== 'visit')
        throw new HttpError(
          422,
          'Seuls les rendez-vous peuvent faire l’objet d’une confirmation en famille.',
        )
      const link = await db.query(
        `SELECT 1 FROM family_links l JOIN family_members m ON m.clinic_id=l.clinic_id AND m.link_id=l.id
        WHERE l.clinic_id=$1 AND l.id=$2 AND m.patient_id=$3 AND l.revoked_at IS NULL AND l.expires_at>clock_timestamp() FOR UPDATE OF l`,
        [clinicId, d.linkId, patientId],
      )
      if (!link.rowCount) throw new HttpError(409, 'Ce lien famille est indisponible pour le dossier.')
    }
    await db.query(
      `INSERT INTO reminder_events(clinic_id,patient_id,kind,visit_id,quote_id,source_version,rule_version,
      event_day,minute,quote_number,amount,action,channel,recipient,link_id,next_on,author_id)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [
        clinicId,
        patientId,
        kind,
        kind === 'visit' ? source : null,
        kind === 'visit' ? null : source,
        current.version,
        current.ruleVersion,
        current.day,
        current.minute,
        current.number,
        current.amount,
        d.action,
        d.action === 'manual' ? d.channel : null,
        d.action === 'manual' ? d.recipient : null,
        d.action === 'portal' ? d.linkId : null,
        next,
        req.actor.id,
      ],
    )
    await audit(db, req.ctx, subjects[kind] + ' · ' + reminderActions[d.action], patientId)
  })
  res.status(201).json({ ok: true })
})
