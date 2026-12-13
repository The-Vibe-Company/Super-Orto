import { Router } from 'express'
import { pool } from '../db.ts'
import { absent } from '../http.ts'
import { idSchema } from '../../shared/models.ts'
import { at, formatDay } from '../../shared/dates.ts'
import { states, timeText, type Visit } from '../../shared/planning.ts'
import { departureActions } from '../../shared/departures.ts'
import { marks, type Marking } from '../../shared/clinical.ts'
import { labStates, type LabState } from '../../shared/operations.ts'
import { euros, quoteNumber, quoteStates, paymentNumber, type QuoteState } from '../../shared/finance.ts'
import { documentNumber } from '../../shared/billing.ts'
import { coverageStates, type CoverageInput } from '../../shared/coverage.ts'
import { outcomes, targets, type Outcome, type CallTarget } from '../../shared/calls.ts'
import {
  reminderActions,
  subjects,
  reminderChannels,
  type Subject,
  type ReminderAction,
  type Channel,
} from '../../shared/reminders.ts'
import { letterStates, letterUpdates } from '../../shared/letters.ts'
import type { CareData } from '../../shared/treatment.ts'
import type { EventItem } from '../../shared/timeline.ts'

type Metadata<T> = T extends object ? Omit<T, 'memo'> : never
type Identified = { id: string }
type IdentifiedBy = Identified & { author: string | null }
type Rows = {
  departures: (IdentifiedBy & {
    visit: string
    action: 'finish' | 'reopen'
    created: string
    reminder: string | null
  })[]
  visits: (Pick<Visit, 'id' | 'day' | 'minute' | 'length' | 'chair' | 'status' | 'kind'> & {
    practitioner: string | null
  })[]
  files: (IdentifiedBy & { day: string; title: string; category: string; photo: boolean })[]
  quotes: (Identified & { day: string; number: number; title: string; status: QuoteState })[]
  bills: (Identified & { day: string; number: number; amount: number; credit: boolean })[]
  payments: (IdentifiedBy & {
    day: string
    number: number
    amount: number
    method: string
    reversal: boolean
  })[]
  coverage: (Identified & {
    created: string
    data: Omit<CoverageInput, 'patientId' | 'note' | 'review'>
  })[]
  lab: (Identified & { due: string; product: string; supplier: string; status: LabState })[]
  tasks: (Identified & {
    due: string
    title: string
    category: string
    done: string | null
    assignee: string | null
  })[]
  calls: (IdentifiedBy & { created: string; target: CallTarget; outcome: Outcome })[]
  reminders: (IdentifiedBy & {
    created: string
    kind: Subject
    action: ReminderAction
    channel: Channel | null
  })[]
  forms: (Identified & { submitted: string; title: string; reviewed: boolean })[]
  colours: (Identified & {
    chosen: string
    day: string
    minute: number
    family: boolean
    reviewed: boolean
    ended: boolean
  })[]
  chart: (IdentifiedBy & { created: string; version: number; teeth: number[]; marking: Marking })[]
  care: (IdentifiedBy & {
    day: string
    done: string | null
    withdrawn: string | null
    data: Metadata<CareData>
  })[]
  annotations: (IdentifiedBy & { created: string; title: string; revision: number })[]
  letters: (Identified & { day: string; title: string; status: keyof typeof letterStates })[]
  replies: (IdentifiedBy & {
    day: string
    title: string
    kind: keyof typeof letterUpdates
    channel: string
  })[]
}

// All parts use one PostgreSQL snapshot of the same (clinic, patient).
// Only project the description needed for the index. No files, answers,
// addresses, letter bodies or family access keys belong in this response.
function historySql(clinical: boolean) {
  const author = ' LEFT JOIN "user" u ON u.id=t.author_id'
  const parts: Record<keyof Rows, string | null> = {
    departures: `t.id,t.visit_id AS visit,t.action,t.created_at AS created,t.reminder_on AS reminder,u.name AS author
       FROM departure_events t ${author}`,
    visits: `t.id,t.day,t.minute,t.length,t.chair,t.status,t.kind,u.name AS practitioner
       FROM visits t LEFT JOIN "user" u ON u.id=t.practitioner_id`,
    files: `t.id,t.file_date AS day,t.title,t.category,(t.mime LIKE 'image/%') AS photo,u.name AS author FROM patient_files t ${author}`,
    quotes: 't.id,t.issued_on AS day,t.number,t.title,t.status FROM quotes t',
    bills: 't.id,t.issued_on AS day,t.number,t.amount,(t.parent_id IS NOT NULL) AS credit FROM bills t',
    payments: `t.id,t.paid_on AS day,t.number,t.amount,t.method,(t.reversal_of IS NOT NULL) AS reversal,u.name AS author FROM receipts t ${author}`,
    coverage: `t.id,t.created_at AS created, json_build_object('kind',t.data->>'kind','form',t.data->>'form','state',t.data->>'state',
      'period',t.data->>'period','handed',t.data->>'handed','sent',t.data->>'sent','decision',t.data->>'decision','started',t.data->>'started') AS data FROM coverage_requests t`,
    lab: 't.id,t.due,t.product,t.supplier,t.status FROM lab_orders t',
    tasks:
      't.id,t.title,t.category,t.due_on AS due,t.done_at AS done,u.name AS assignee FROM tasks t LEFT JOIN "user" u ON u.id=t.assignee_id',
    calls: `t.id,t.created_at AS created,t.target,t.outcome,u.name AS author FROM contact_events t ${author}`,
    reminders: `t.id,t.created_at AS created,t.action,t.kind,t.channel,u.name AS author FROM reminder_events t ${author}`,
    forms:
      "t.id,t.submitted_at AS submitted,t.spec->>'title' AS title,t.reviewed_at IS NOT NULL AS reviewed FROM questionnaires t",
    colours: clinical
      ? `t.id,t.chosen_at AS chosen,t.day,t.minute,t.link_id IS NOT NULL AS family,
         t.reviewed_at IS NOT NULL AS reviewed,t.ended_at IS NOT NULL AS ended FROM colour_wishes t`
      : null,
    chart: clinical
      ? `t.id,t.created_at AS created,t.version,t.teeth,t.marking,u.name AS author FROM chart_entries t ${author}`
      : null,
    care: clinical
      ? `t.id,t.day,t.done_on AS done,t.withdrawn_at AS withdrawn,t.data-'memo' AS data,u.name AS author FROM care_items t ${author}`
      : null,
    annotations: clinical
      ? `t.file_id AS id,t.created_at AS created,t.title,t.revision,u.name AS author FROM photo_annotations t ${author}`
      : null,
    letters: clinical
      ? "t.id,t.info->>'date' AS day,t.info->>'subject' AS title,t.status FROM letters t"
      : null,
    replies: clinical
      ? `t.id,t.happened_on AS day,l.info->>'subject' AS title,t.kind,t.channel,u.name AS author FROM letter_events t
    JOIN letters l ON t.clinic_id=l.clinic_id AND t.patient_id=l.patient_id AND t.letter_id=l.id
    LEFT JOIN "user" u ON t.actor_id=u.id`
      : null,
  }
  const filters: Partial<Record<keyof Rows, string>> = {
    departures: " AND t.action IN ('finish','reopen')",
    files: clinical ? '' : " AND t.category='Administratif'",
    forms: ' AND t.submitted_at IS NOT NULL' + (clinical ? '' : " AND t.spec->>'clinical'='false'"),
    colours: ' AND t.chosen_at IS NOT NULL',
  }
  const keys = Object.keys(parts) as (keyof Rows)[]
  const projected = keys.map((k) =>
    parts[k]
      ? `(SELECT coalesce(json_agg(e),'[]'::json) FROM (
     SELECT ${parts[k]} WHERE t.clinic_id=p.clinic_id AND t.patient_id=p.id${filters[k] ?? ''}
   ) e) AS "${k}"`
      : `'[]'::json AS "${k}"`,
  )
  return 'SELECT ' + projected.join(',') + ' FROM patients p WHERE p.clinic_id=$1 AND p.id=$2'
}
const admin = historySql(false),
  practitioner = historySql(true)
const join = (...s: (string | null | undefined)[]) => s.filter(Boolean).join(' · ')
const iso = (stamp: string) => at(stamp).toISODate()!
function timed(stamp: string) {
  const d = at(stamp)
  return { day: d.toISODate()!, minute: d.hour * 60 + d.minute }
}
function compile(rows: Rows): EventItem[] {
  const out: EventItem[] = []
  for (const d of rows.departures)
    out.push({
      source: 'departure',
      id: d.visit,
      part: d.id,
      ...timed(d.created),
      title: departureActions[d.action],
      info: d.reminder ? 'Rappel créé pour le ' + formatDay(d.reminder) : undefined,
      author: d.author,
    })
  for (const v of rows.visits)
    out.push({
      source: 'visit',
      id: v.id,
      day: v.day,
      minute: v.minute,
      title: v.kind,
      status: states[v.status],
      info: join(v.length + ' min', 'Fauteuil ' + v.chair, v.practitioner),
    })
  for (const f of rows.files)
    out.push({
      source: 'file',
      id: f.id,
      day: f.day,
      title: f.title,
      info: f.category,
      author: f.author,
      preview: f.photo,
    })
  for (const a of rows.annotations)
    out.push({
      source: 'annotation',
      id: a.id,
      part: String(a.revision),
      version: a.revision,
      ...timed(a.created),
      title: a.title || 'Photo annotée',
      info: 'Version ' + a.revision,
      author: a.author,
    })
  for (const c of rows.chart)
    out.push({
      source: 'chart',
      id: c.id,
      ...timed(c.created),
      title: c.marking === 'clear' ? 'Repère effacé' : marks[c.marking].label,
      info: join('Version ' + c.version, (c.teeth.length > 1 ? 'Dents ' : 'Dent ') + c.teeth.join(', ')),
      version: c.version,
      author: c.author,
    })
  for (const c of rows.care) {
    const d = c.data
    const title =
      d.kind === 'milestone' ? d.title : d.kind === 'delivery' ? 'Remise d’aligneurs' : d.source
    const info =
      d.kind === 'delivery'
        ? join('N° ' + d.first + (d.last !== d.first ? ' à ' + d.last : ''), d.arch)
        : join(
            d.appliance,
            d.step != null && d.total ? 'Étape ' + d.step + ' / ' + d.total : '',
            c.done && c.done !== c.day ? 'Prévu le ' + formatDay(c.day) : '',
          )
    out.push({
      source: 'care',
      id: c.id,
      day: c.withdrawn ? iso(c.withdrawn) : c.done || c.day,
      title,
      info,
      author: c.author,
      status: c.withdrawn
        ? 'Retiré'
        : c.done
          ? 'Réalisé'
          : d.kind === 'milestone'
            ? 'Planifié'
            : undefined,
    })
  }
  for (const q of rows.quotes)
    out.push({
      source: 'quote',
      id: q.id,
      day: q.day,
      title: q.title,
      status: quoteStates[q.status],
      info: 'Devis ' + quoteNumber(q.number),
    })
  for (const b of rows.bills)
    out.push({
      source: 'bill',
      id: b.id,
      day: b.day,
      title: (b.credit ? 'Avoir ' : 'Facture ') + documentNumber(b.number, b.credit),
      info: euros(b.amount),
    })
  for (const p of rows.payments)
    out.push({
      source: 'payment',
      id: p.id,
      day: p.day,
      title: (p.reversal ? 'Annulation de règlement ' : 'Règlement ') + paymentNumber(p.number),
      info: join(euros(p.amount), p.method),
      author: p.author,
    })
  for (const { id, created, data: d } of rows.coverage) {
    const info = join(d.form, d.kind, d.period)
    const stamps = [
      ['handed', 'Remise à la famille'],
      ['sent', 'Envoi signalé'],
      [
        'decision',
        d.state === 'declined'
          ? 'Refus renseigné'
          : d.state === 'approved'
            ? 'Accord renseigné'
            : 'Décision renseignée',
      ],
      ['started', 'Début des soins'],
    ] as const
    const valid = stamps.filter(([part]) => !!d[part])
    if (!valid.length)
      out.push({
        source: 'coverage',
        id,
        day: iso(created),
        title: 'Demande d’accord créée',
        status: coverageStates[d.state],
        info,
      })
    for (const [part, title] of valid)
      out.push({ source: 'coverage', id, part, day: d[part], title, info })
  }
  for (const l of rows.lab)
    out.push({
      source: 'lab',
      id: l.id,
      day: l.due,
      title: l.product,
      info: join('Échéance du laboratoire', l.supplier),
      status: labStates[l.status],
    })
  for (const t of rows.tasks)
    out.push({
      source: 'task',
      id: t.id,
      ...(t.done ? timed(t.done) : { day: t.due }),
      title: t.title,
      status: t.done ? 'Terminée' : 'Échéance',
      info: join(t.category, t.assignee),
    })
  for (const c of rows.calls)
    out.push({
      source: 'call',
      id: c.id,
      ...timed(c.created),
      title: outcomes[c.outcome],
      info: targets[c.target],
      author: c.author,
    })
  for (const m of rows.reminders)
    out.push({
      source: 'reminder',
      id: m.id,
      ...timed(m.created),
      title: reminderActions[m.action],
      info: join(subjects[m.kind], m.channel && reminderChannels[m.channel]),
      author: m.author,
    })
  for (const f of rows.forms)
    out.push({
      source: 'form',
      id: f.id,
      ...timed(f.submitted),
      title: f.title,
      status: f.reviewed ? 'Relu' : 'À relire',
      info: 'Questionnaire reçu',
    })
  for (const palette of rows.colours)
    out.push({
      source: 'colour',
      id: palette.id,
      ...timed(palette.chosen),
      title: palette.family ? 'Palette transmise par la famille' : 'Palette choisie au cabinet',
      info: 'Séance du ' + formatDay(palette.day, 'd LLLL yyyy') + ' à ' + timeText(palette.minute),
      status: palette.ended ? 'Classée' : palette.reviewed ? 'Consultée' : 'À découvrir',
    })
  for (const l of rows.letters)
    out.push({ source: 'letter', id: l.id, day: l.day, title: l.title, status: letterStates[l.status] })
  for (const r of rows.replies)
    out.push({
      source: 'letter',
      part: 'event',
      id: r.id,
      day: r.day,
      title: r.title,
      info: join(letterUpdates[r.kind], r.channel),
      author: r.author,
    })
  return out
}
export const timelineRouter = Router({ mergeParams: true })
timelineRouter.get('/patients/:id/history', async (req, res) => {
  const id = idSchema.parse(req.params.id)
  const { rows } = await pool.query<Rows>(req.ctx.role === 'assistant' ? admin : practitioner, [
    req.ctx.clinicId,
    id,
  ])
  if (!rows[0]) throw absent()
  res.json(compile(rows[0]))
})
