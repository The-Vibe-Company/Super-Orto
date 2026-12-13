import { allowedReason } from './reasons.ts'
import { z } from 'zod'
import {
  plain,
  idSchema,
  noteSchema,
  versionSchema,
  type PatientSummary,
  type Settings,
} from './models.ts'
import { currentMinute, inOpeningHours, isFree, visitSchema, type Visit, type Slot } from './planning.ts'
import { today } from './dates.ts'
import { importMaximum, sourceRefSchema } from './transfer.ts'

export const matchSchema = z
  .object({
    sourceRef: sourceRefSchema,
    number: z.number().int().min(1).max(2147483647).nullable(),
    firstName: z.string().trim().max(80),
    lastName: z.string().trim().max(80),
    birthDate: z.union([z.literal(''), z.iso.date()]),
  })
  .strict()
export type Match = z.output<typeof matchSchema>
export type Identifiers = Pick<
  PatientSummary,
  'id' | 'number' | 'version' | 'sourceRef' | 'archivedAt' | 'firstName' | 'lastName' | 'birthDate'
>
const identity = (m: Pick<Identifiers, 'firstName' | 'lastName' | 'birthDate'>) =>
  JSON.stringify([plain(m.firstName), plain(m.lastName), m.birthDate])
export function matcher(patients: Identifiers[]) {
  const bySource = new Map<string, Identifiers>(),
    byNumber = new Map<number, Identifiers>(),
    byName = new Map<string, Identifiers[]>()
  for (const p of patients) {
    if (p.sourceRef) bySource.set(p.sourceRef, p)
    byNumber.set(p.number, p)
    const key = identity(p)
    const others = byName.get(key)
    if (others) others.push(p)
    else byName.set(key, [p])
  }
  return (key: Match): { error: string; patient?: Identifiers } => {
    let p: Identifiers | undefined
    if (key.sourceRef) {
      p = bySource.get(key.sourceRef)
      if (!p) return { error: 'Référence d’origine inconnue' }
    } else if (key.number) {
      p = byNumber.get(key.number)
      if (!p) return { error: 'Numéro Super Orto inconnu' }
    } else {
      if (!key.firstName || !key.lastName || !key.birthDate)
        return { error: 'Indiquez un numéro de dossier ou le nom, le prénom et la date de naissance' }
      const group = byName.get(identity(key)) ?? []
      if (group.length > 1) return { error: 'Plusieurs dossiers correspondent. Précisez un numéro.' }
      if (!group[0]) return { error: 'Identité introuvable. Vérifiez le nom et la date de naissance.' }
      p = group[0]
    }
    if (p.archivedAt) return { error: 'Dossier archivé. Restaurez-le avant la reprise.' }
    if (
      (key.number && p.number !== key.number) ||
      (key.birthDate && key.birthDate !== p.birthDate) ||
      (key.firstName && plain(p.firstName) !== plain(key.firstName)) ||
      (key.lastName && plain(p.lastName) !== plain(key.lastName))
    )
      return { error: 'Les informations fournies ne correspondent pas au même dossier' }
    return { error: '', patient: p }
  }
}

export const baseRow = z
  .object({
    line: z
      .number()
      .int()
      .min(2)
      .max(importMaximum + 1),
    patientId: idSchema,
    version: versionSchema,
    key: matchSchema,
  })
  .strict()
export const noteRowSchema = baseRow
  .extend({
    note: noteSchema,
    sourceAuthor: z.string().trim().max(120),
  })
  .strict()
export const importVisitStates = ['scheduled', 'confirmed', 'done', 'cancelled', 'missed'] as const
export const visitRowSchema = baseRow
  .extend({
    slot: visitSchema,
    status: z.enum(importVisitStates),
  })
  .strict()
  .refine((r) => r.slot.patientId === r.patientId, {
    message: 'Le dossier et le rendez-vous doivent correspondre.',
  })
export type ImportedNote = z.output<typeof noteRowSchema>
export type ImportedVisit = z.output<typeof visitRowSchema>
export type HistoryRow = ImportedNote | ImportedVisit

const upload = <T extends z.ZodType<HistoryRow>>(schema: T) =>
  z
    .object({
      demoOnly: z.literal(true),
      rows: z.array(schema).min(1).max(importMaximum),
    })
    .strict()
    .refine(({ rows }) => new Set(rows.map((r) => r.line)).size === rows.length, {
      message: 'Un numéro de ligne est utilisé deux fois.',
    })
export const notesUpload = upload(noteRowSchema)
export const visitsUpload = upload(visitRowSchema)

export const noteIdentity = (r: ImportedNote) =>
  JSON.stringify([r.patientId, r.note.date, r.note.category, r.note.title, r.note.body])
export function noteReview() {
  const seen = new Map<string, number>()
  const day = today()
  return (r: ImportedNote) => {
    if (r.note.date > day) return 'La date de la note est à venir'
    if (r.key.birthDate && r.note.date < r.key.birthDate) return 'La note précède la date de naissance'
    const id = noteIdentity(r)
    const duplicate = seen.get(id)
    if (duplicate) return 'Note identique à la ligne ' + duplicate
    seen.set(id, r.line)
    return ''
  }
}

export type Occupied = Slot & Pick<Visit, 'status'>
export function calendarReview(visits: Occupied[], settings: Settings) {
  const day = today(),
    minute = currentMinute()
  const byDay = new Map<string, Array<Occupied & { line?: number }>>()
  function add(v: Occupied & { line?: number }) {
    const same = byDay.get(v.day)
    if (!same) byDay.set(v.day, [v])
    else same.push(v)
  }
  for (const v of visits) add(v)
  return (row: ImportedVisit) => {
    const { slot, status } = row
    if (!allowedReason(settings, slot.kind)) return 'Motif de rendez-vous inconnu ou archivé'
    const past = slot.day < day || (slot.day === day && slot.minute + slot.length <= minute)
    if (row.key.birthDate && slot.day < row.key.birthDate)
      return 'Le rendez-vous précède la date de naissance'
    if (past && (status === 'scheduled' || status === 'confirmed'))
      return 'Rendez-vous passé. Indiquez Terminé, Absent ou Annulé.'
    if (!past && (status === 'done' || status === 'missed'))
      return 'Le créneau n’est pas terminé. Vérifiez le statut.'
    if (slot.chair > settings.chairs) return 'Ce fauteuil n’existe pas dans le cabinet'
    if (!past && status !== 'cancelled' && !inOpeningHours(slot, settings))
      return slot.practitionerId
        ? 'Créneau hors disponibilités du cabinet ou du praticien'
        : 'Créneau en dehors des horaires du cabinet'
    for (const v of byDay.get(slot.day) ?? []) {
      const where = v.line ? ' à la ligne ' + v.line : ' dans l’agenda'
      if (
        v.patientId === slot.patientId &&
        v.minute === slot.minute &&
        v.kind === slot.kind &&
        v.status === status
      )
        return 'Rendez-vous déjà présent' + where
      if (status === 'cancelled' || status === 'missed' || isFree(slot, v)) continue
      return (
        (v.patientId === slot.patientId
          ? 'Patient'
          : v.chair === slot.chair
            ? 'Fauteuil'
            : 'Praticien') +
        ' déjà réservé' +
        where
      )
    }
    add({ ...slot, status, line: row.line })
    return ''
  }
}
export type ImportDetail = {
  id: string
  patientId: string
  day: string
  kind: string
  minute: number | null
  status: Visit['status'] | null
  sourceAuthor: string | null
}
