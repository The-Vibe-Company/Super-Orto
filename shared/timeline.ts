import { at, formatDay } from './dates.ts'
import { plain, type Note, type Patient } from './models.ts'
import { timeText } from './planning.ts'

export const sections = {
  encounters: 'Rendez-vous',
  treatment: 'Suivi',
  files: 'Documents',
  contact: 'Échanges',
  money: 'Honoraires',
  admin: 'Organisation',
} as const
export type Section = keyof typeof sections
export const origins = {
  visit: ['encounters', 'Rendez-vous', 'rdv'],
  departure: ['admin', 'Départ', 'rdv'],
  note: ['treatment', 'Note', 'notes'],
  care: ['treatment', 'Parcours', 'parcours'],
  chart: ['treatment', 'Schéma dentaire', 'schema'],
  file: ['files', 'Document', 'documents'],
  annotation: ['files', 'Annotation', 'documents'],
  letter: ['contact', 'Courrier', 'courriers'],
  form: ['contact', 'Questionnaire', 'famille'],
  colour: ['contact', 'Couleurs', 'famille'],
  call: ['contact', 'Appel', 'dossier'],
  reminder: ['contact', 'Relance', 'taches'],
  quote: ['money', 'Devis', 'finances'],
  payment: ['money', 'Règlement', 'finances'],
  bill: ['money', 'Facturation', 'finances'],
  coverage: ['admin', 'Prise en charge', 'accords'],
  lab: ['admin', 'Laboratoire', 'laboratoire'],
  task: ['admin', 'Tâche', 'taches'],
  record: ['admin', 'Dossier', 'dossier'],
} as const satisfies Record<string, readonly [Section, string, string]>
export type Origin = keyof typeof origins
export type EventItem = {
  source: Origin
  id: string
  part?: string
  day: string
  minute?: number
  title: string
  status?: string
  info?: string
  author?: string | null
  text?: string
  version?: number
  preview?: boolean
}
export const eventKey = (e: EventItem) => [e.source, e.id, e.part].join('/')
export const sectionOf = (e: EventItem) => origins[e.source][0]
export function recordEvents(
  items: EventItem[],
  patient: Pick<Patient, 'id' | 'createdAt' | 'archivedAt'>,
  notes: Note[],
) {
  // Notes come from the already role-filtered dossier response. They are
  // never duplicated in the timeline endpoint, including their free text.
  const list = items.slice()
  list.push({
    source: 'record',
    id: patient.id,
    day: at(patient.createdAt).toISODate()!,
    title: 'Ouverture du dossier',
    part: 'open',
  })
  if (patient.archivedAt)
    list.push({
      source: 'record',
      id: patient.id,
      day: at(patient.archivedAt).toISODate()!,
      title: 'Dossier archivé',
      part: 'archive',
    })
  for (const n of notes)
    list.push({
      source: 'note',
      id: n.id,
      day: n.date,
      title: n.title || n.category,
      info: n.title ? n.category : undefined,
      author: n.author,
      text: n.body,
    })
  return list
}
export type Scope = 'history' | 'future' | 'all'
export type Criteria = { scope: Scope; section: Section | ''; search: string; from: string; to: string }
export const allHistory: Criteria = { scope: 'history', section: '', search: '', from: '', to: '' }
const lexical = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
export function filterEvents(items: EventItem[], query: Criteria, today: string) {
  const tokens = plain(query.search).split(/\s+/).filter(Boolean)
  const { scope, section, from, to } = query
  const byTime = scope === 'future' ? 1 : -1
  return items
    .filter((e) => {
      if ((scope === 'history' && e.day > today) || (scope === 'future' && e.day <= today)) return false
      if ((from && e.day < from) || (to && e.day > to)) return false
      if (section && sectionOf(e) !== section) return false
      if (!tokens.length) return true
      const [group, source] = origins[e.source]
      const haystack = plain(
        [
          e.title,
          e.info,
          e.text,
          e.status,
          e.author,
          sections[group],
          source,
          e.day,
          e.day.split('-').reverse().join('/'),
          e.minute == null ? '' : timeText(e.minute),
        ].join(' '),
      )
      return tokens.every((t) => haystack.includes(t))
    })
    .sort(
      (a, b) =>
        byTime * lexical(a.day, b.day) ||
        (a.minute ?? 1440) - (b.minute ?? 1440) ||
        (b.version ?? 0) - (a.version ?? 0) ||
        lexical(eventKey(a), eventKey(b)),
    )
}

const ordinal = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1
const monthDate = (n: number) => Math.floor(n / 12) + '-' + String((n % 12) + 1).padStart(2, '0') + '-01'
export type Period = {
  id: string
  start: string
  end: string
  label: string
  caption: string
  count: number
  totals: Map<Section, number>
}
// A short history is shown by month. Longer histories align to calendar
// quarters, semesters, years or whole year groups, with at most 12 bars.
export function periods(items: EventItem[], today: string, span = items): Period[] {
  let first = Infinity,
    last = -Infinity
  for (const e of span) {
    const m = ordinal(e.day)
    first = Math.min(first, m)
    last = Math.max(last, m)
  }
  if (!span.length) first = last = ordinal(today)
  const size =
    [1, 3, 6, 12, 24, 36, 60, 120, 240].find((n) => Math.floor(last / n) - Math.floor(first / n) < 12) ??
    360
  const slots = Math.floor(last / size) - Math.floor(first / size) + 1
  const count = size === 1 ? Math.max(slots, 6) : Math.max(4, slots)
  const head = Math.floor(first / size),
    tail = Math.floor(last / size)
  const startAt = Math.max(
    Math.floor((1900 * 12) / size),
    Math.min(head, Math.max(tail, Math.floor(ordinal(today) / size)) - count + 1),
  )
  const result = Array.from({ length: count }, (_, i): Period => {
    const n = (startAt + i) * size
    const start = monthDate(n),
      end = at(monthDate(n + size))
        .minus({ days: 1 })
        .toISODate()!
    const year = start.slice(0, 4),
      endYear = end.slice(0, 4)
    const label =
      size === 1
        ? formatDay(start, 'LLL')
        : size === 3
          ? 'T' + (Math.floor((n % 12) / 3) + 1)
          : size === 6
            ? 'S' + (Math.floor((n % 12) / 6) + 1)
            : year
    const caption =
      size === 1
        ? formatDay(start, 'LLLL yyyy')
        : size < 12
          ? formatDay(start, 'LLL') + ' – ' + formatDay(end, 'LLL yyyy')
          : year === endYear
            ? year
            : year + ' – ' + endYear
    return { id: start + '/' + end, start, end, label, caption, count: 0, totals: new Map() }
  })
  for (const item of items) {
    const group = result[Math.floor(ordinal(item.day) / size) - startAt]
    const category = sectionOf(item)
    group.count++
    group.totals.set(category, (group.totals.get(category) ?? 0) + 1)
  }
  return result
}
export const atPeriod = (items: EventItem[], p: Period | undefined) =>
  p ? items.filter((i) => i.day >= p.start && i.day <= p.end) : items
export function groupDates(items: EventItem[]) {
  const days = new Map<string, EventItem[]>()
  for (const e of items) {
    const group = days.get(e.day)
    if (group) group.push(e)
    else days.set(e.day, [e])
  }
  return Array.from(days, ([day, entries]) => ({ day, entries }))
}
export function eventUrl(patient: string, e: EventItem) {
  const query = new URLSearchParams({ onglet: origins[e.source][2] })
  if (e.source === 'chart' && e.version) {
    query.set('vue', '3d')
    query.set('version', String(e.version))
  }
  if (e.source === 'file' || e.source === 'annotation') query.set('piece', e.id)
  if (e.source === 'annotation' && e.part) query.set('annotation', e.part)
  if (e.source === 'bill') query.set('vue', 'bills')
  if (e.source === 'form') query.set('vue', 'forms')
  if (e.source === 'colour') {
    query.set('vue', 'couleurs')
    query.set('palette', e.id)
  }
  return '/app/patients/' + patient + '?' + query.toString()
}
