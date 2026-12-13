import { reasonFor, reasonNames, reasonKey } from '../../shared/reasons.ts'
import { formatDay, now, today } from '../../shared/dates.ts'
import { noteKinds, patientName, plain, reference, type Clinic } from '../../shared/models.ts'
import { states, suggestSlots, timeText, type Visit, type Slot } from '../../shared/planning.ts'
import { csvPassages } from './passageText.ts'
import { passagesSchema, splitTime, timingFits } from '../../shared/passages.ts'
import {
  calendarReview,
  importVisitStates,
  matcher,
  matchSchema,
  noteIdentity,
  noteReview,
  noteRowSchema,
  visitRowSchema,
  type HistoryRow,
  type Identifiers,
  type ImportedNote,
  type ImportedVisit,
  type Match,
} from '../../shared/historyImport.ts'
import { cellText, csv, normalize, normalizeDate, readGrid, type Grid } from './csv.ts'

export const keyLabels = {
  sourceRef: 'Référence d’origine',
  number: 'N° Super Orto',
  firstName: 'Prénom',
  lastName: 'Nom',
  birthDate: 'Date de naissance',
  day: 'Date',
}
export const noteLabels = {
  ...keyLabels,
  category: 'Catégorie',
  title: 'Titre',
  body: 'Texte de la note',
  sourceAuthor: 'Auteur d’origine',
}
export const visitLabels = {
  ...keyLabels,
  minute: 'Heure',
  length: 'Durée en minutes',
  kind: 'Motif',
  chair: 'Fauteuil',
  practitioner: 'Praticien',
  passages: 'Passages praticien',
  status: 'Statut',
  remark: 'Commentaire',
}
type BaseKey = keyof typeof keyLabels
type NoteKey = keyof typeof noteLabels
type VisitKey = keyof typeof visitLabels
export const headerAliases = {
  sourceRef: [
    'ancien numéro',
    'ancien n°',
    'référence source',
    'identifiant patient',
    'id patient',
    'numéro de dossier',
    'dossier',
    'code patient',
    'numéro patient',
    'n° patient',
    'n° dossier',
    'n° de dossier',
    'référence patient',
  ],
  number: ['numéro Super Orto', 'dossier Super Orto'],
  firstName: ['prénom patient', 'prenom du patient'],
  lastName: ['nom de famille', 'nom patient', 'nom du patient'],
  birthDate: ['naissance', 'date naissance', 'né le', 'ddn'],
  day: ['date du rendez-vous', 'date de la note', 'date rdv', 'jour'],
}
export const parseNotes = (raw: string) =>
  readGrid(raw, noteLabels, {
    ...headerAliases,
    category: ['type', 'type de note'],
    title: ['objet', 'intitulé', 'sujet'],
    body: ['contenu', 'note', 'texte', 'observations', 'compte rendu'],
    sourceAuthor: ['auteur', 'praticien', 'médecin'],
  })
export const parseVisits = (raw: string) =>
  readGrid(raw, visitLabels, {
    ...headerAliases,
    minute: ['heure de début', 'début', 'heure rdv', 'horaire'],
    length: ['durée', 'durée (min)', 'durée minutes', 'minutes'],
    kind: ['type', 'libellé', 'type de rendez-vous'],
    chair: ['poste', 'n° fauteuil', 'salle'],
    practitioner: ['nom du praticien', 'orthodontiste', 'médecin'],
    passages: ['passages du praticien', 'horaires praticien', 'horaires du praticien'],
    status: ['état', 'état du rdv'],
    remark: ['remarque', 'détails', 'note'],
  })
export function missingFields(mapping: string[], kind: 'notes' | 'visits') {
  if (
    !mapping.includes('number') &&
    !mapping.includes('sourceRef') &&
    !['firstName', 'lastName', 'birthDate'].every((k) => mapping.includes(k))
  )
    return 'Associez une référence, un numéro Super Orto ou les trois colonnes Nom, Prénom et Date de naissance.'
  const required = kind === 'notes' ? ['day', 'body'] : ['day', 'minute', 'length', 'kind', 'chair']
  const labels = { ...noteLabels, ...visitLabels }
  const missing = required
    .filter((k) => !mapping.includes(k))
    .map((k) => labels[k as keyof typeof labels])
  return missing.length ? 'Colonnes à associer · ' + missing.join(', ') : ''
}

export function asTime(raw: string, duration = false) {
  if (duration && /^\d{1,3}\s*(?:min(?:utes?)?)?$/i.test(raw)) return Number.parseInt(raw, 10)
  const match = /^(\d{1,2})\s*(?::\s*(\d{2})|h\s*(\d{2})?)(?::00)?$/i.exec(raw)
  if (!match) return NaN
  const minutes = Number(match[2] || match[3] || 0)
  return minutes > 59 ? NaN : Number(match[1]) * 60 + minutes
}
function asPassages(raw: string, minute: number, length: number) {
  if (!raw) return null
  const parsed = passagesSchema.safeParse(
    raw.split(/[·/|]/).map((range) => {
      const times = range.split(/[-–—]/)
      if (times.length !== 2) return null
      return { start: asTime(times[0].trim()) - minute, end: asTime(times[1].trim()) - minute }
    }),
  )
  return parsed.success && timingFits({ length, passages: parsed.data }) ? parsed.data : undefined
}
export function matchKey(row: Record<BaseKey, string>): Match | null {
  const match = /^(?:P-?)?(\d+)$/i.exec(row.number)
  const parsed = matchSchema.safeParse({
    firstName: row.firstName,
    lastName: row.lastName,
    sourceRef: row.sourceRef,
    birthDate: normalizeDate(row.birthDate),
    number: row.number ? (match ? Number(match[1]) : NaN) : null,
  })
  return parsed.data ?? null
}
export type HistoryPreview<T extends HistoryRow> = {
  line: number
  name: string
  detail: string
  error: string
  record: T | null
  signature: string
}
function analyze<K extends BaseKey | string, T extends HistoryRow>(
  sheet: Grid<K>,
  patients: Identifiers[],
  keys: Record<K, string>,
  prepare: (
    row: Record<K & string, string>,
    base: Pick<HistoryRow, 'line' | 'key' | 'patientId' | 'version'>,
  ) => T | string,
  describe: (record: T) => string,
  review: (record: T) => string,
): HistoryPreview<T>[] {
  const find = matcher(patients)
  const columns = Object.keys(keys).map((k) => [k, sheet.mapping.indexOf(k as K)] as const)
  return sheet.rows.map((cells, index) => {
    const row = Object.fromEntries(columns.map(([key, i]) => [key, cellText(cells[i] ?? '')])) as Record<
      K,
      string
    > &
      Record<BaseKey, string>
    const line = index + 2
    const base = {
      line,
      name: [row.firstName, row.lastName].filter(Boolean).join(' ') || row.sourceRef || row.number,
      detail: [row.sourceRef, row.number, row.day].filter(Boolean).join(' · '),
      signature: '',
      record: null,
    }
    if (cells.length !== sheet.header.length)
      return { ...base, error: 'Nombre de colonnes différent de l’en-tête' }
    const key = matchKey(row)
    if (!key) return { ...base, error: 'Vérifiez les numéros, les noms et la date de naissance' }
    const { error, patient } = find(key)
    if (!patient) return { ...base, error }
    base.name = patientName(patient)
    base.detail = [reference(patient.number), patient.sourceRef, row.day].filter(Boolean).join(' · ')
    const record = prepare(row, { line, key, patientId: patient.id, version: patient.version })
    if (typeof record === 'string') return { ...base, error: record }
    const day = 'note' in record ? record.note.date : record.slot.day
    if (patient.birthDate && day < patient.birthDate)
      return { ...base, error: 'La date précède la naissance du patient' }
    return {
      ...base,
      record,
      signature: patient.id + '-' + patient.version,
      detail: [reference(patient.number), patient.sourceRef, describe(record)]
        .filter(Boolean)
        .join(' · '),
      error: review(record),
    }
  })
}

export function reviewNotes(
  sheet: Grid<NoteKey>,
  patients: Identifiers[],
  existing = new Set<string>(),
) {
  const check = noteReview()
  return analyze<NoteKey, ImportedNote>(
    sheet,
    patients,
    noteLabels,
    (r, base) => {
      const category = r.category
        ? noteKinds.find((k) => normalize(k) === normalize(r.category))
        : 'Séance'
      if (!category) return 'Catégorie inconnue. Utilisez ' + noteKinds.join(', ') + '.'
      const parsed = noteRowSchema.safeParse({
        ...base,
        sourceAuthor: r.sourceAuthor,
        note: { date: normalizeDate(r.day), category, title: r.title, body: r.body },
      })
      if (!parsed.success) {
        const field = String(parsed.error.issues[0]?.path.at(-1))
        return field === 'date'
          ? 'Date de note invalide'
          : field === 'body'
            ? 'Indiquez un texte de 1 à 8 000 caractères'
            : field === 'title'
              ? 'Titre trop long (150 caractères au maximum)'
              : 'Vérifiez l’auteur (120 caractères au maximum)'
      }
      return parsed.data
    },
    (r) => formatDay(r.note.date) + ' · ' + r.note.category + (r.note.title ? ' · ' + r.note.title : ''),
    (r) => (existing.has(noteIdentity(r)) ? 'Cette note existe déjà dans le dossier' : check(r)),
  )
}
export function reviewVisits(
  sheet: Grid<VisitKey>,
  patients: Identifiers[],
  clinic: Pick<Clinic, 'members' | 'settings'>,
  visits: Visit[],
) {
  const check = calendarReview(visits, clinic.settings)
  const practitioners = clinic.members.filter((m) => m.role !== 'assistant')
  return analyze<VisitKey, ImportedVisit>(
    sheet,
    patients,
    visitLabels,
    (r, base) => {
      const kind = reasonNames(clinic.settings).find((k) => reasonKey(k) === reasonKey(r.kind))
      if (!kind) return 'Motif inconnu. Choisissez un motif de l’agenda.'
      const status = r.status
        ? importVisitStates.find(
            (s) => normalize(states[s]) === normalize(r.status) || s === plain(r.status),
          )
        : 'scheduled'
      if (!status)
        return 'Statut inconnu. Utilisez ' + importVisitStates.map((s) => states[s]).join(', ') + '.'
      const staff = practitioners.filter(
        (m) =>
          plain(m.name) === plain(r.practitioner) ||
          m.email.toLowerCase() === r.practitioner.toLowerCase(),
      )
      if (r.practitioner && staff.length !== 1)
        return 'Praticien inconnu ou ambigu. Vérifiez le nom ou l’adresse e-mail.'
      const chair = /^(?:fauteuil\s*)?(\d+)$/i.exec(r.chair)
      const minute = asTime(r.minute)
      const length = asTime(r.length, true)
      const passages = asPassages(r.passages, minute, length)
      if (passages === undefined)
        return 'Vérifiez les passages du praticien. Pour 30 min à 9 h, indiquez par exemple 09:00-09:10 / 09:20-09:30.'
      if (passages && !r.practitioner) return 'Indiquez le praticien qui effectue ces passages.'
      const result = visitRowSchema.safeParse({
        ...base,
        status,
        slot: {
          patientId: base.patientId,
          practitionerId: r.practitioner ? staff[0].id : null,
          day: normalizeDate(r.day),
          minute,
          length,
          passages,
          kind,
          chair: chair ? Number(chair[1]) : NaN,
          remark: r.remark,
        },
      })
      if (!result.success) {
        const issue = result.error.issues[0]
        const key = String(issue.path.at(-1))
        if (issue.code === 'custom') return issue.message
        const problems: Record<string, string> = {
          minute: 'Indiquez une heure entre 06:00 et 21:50',
          day: 'Date de rendez-vous invalide',
          length: 'Durée invalide. Prévoyez au moins 10 minutes.',
          chair: 'Fauteuil invalide',
          remark: 'Commentaire trop long (800 caractères au maximum)',
        }
        return problems[key] ?? 'Vérifiez le rendez-vous'
      }
      return result.data
    },
    (r) =>
      formatDay(r.slot.day) +
      ' à ' +
      timeText(r.slot.minute) +
      ' · ' +
      r.slot.kind +
      ' · F' +
      r.slot.chair +
      ' · ' +
      states[r.status] +
      (splitTime(r.slot) ? ' · Praticien ' + csvPassages(r.slot) : ''),
    check,
  )
}

export function historyTemplate(
  kind: 'notes' | 'visits',
  patients: Identifiers[],
  clinic: Pick<Clinic, 'settings'>,
  visits: Visit[],
) {
  const active = patients.filter((p) => !p.archivedAt)
  const patient = active.find((p) => p.sourceRef === 'AZ-120') ?? active[0]
  const ref = patient?.sourceRef ?? (patient ? '' : 'AZ-120')
  const number = patient && !ref ? reference(patient.number) : ''
  if (kind === 'notes')
    return csv([
      [
        'Référence d’origine',
        'N° Super Orto',
        'Date',
        'Catégorie',
        'Titre',
        'Texte de la note',
        'Auteur d’origine',
      ],
      [
        ref,
        number,
        formatDay(today()),
        'Administratif',
        'Reprise du dossier',
        'Dossier de démonstration vérifié.',
        'Camille Exemple',
      ],
    ])
  const slot: Slot = {
    patientId: patient?.id ?? null,
    practitionerId: null,
    day: now().plus({ days: 1 }).toISODate()!,
    minute: 540,
    length: reasonFor(clinic.settings, 'Contrôle').length,
    chair: 1,
    kind: 'Contrôle',
    remark: '',
  }
  const next =
    suggestSlots(slot, visits, clinic.settings, undefined, today(), 0, { limit: 1 })[0] ?? slot
  return csv([
    [
      'Référence d’origine',
      'N° Super Orto',
      'Date',
      'Heure',
      'Durée en minutes',
      'Motif',
      'Fauteuil',
      'Praticien',
      'Passages praticien',
      'Statut',
      'Commentaire',
    ],
    [
      ref,
      number,
      formatDay(next.day),
      timeText(next.minute),
      next.length,
      next.kind,
      next.chair,
      '',
      '',
      'Planifié',
      'Exemple de reprise',
    ],
  ])
}
