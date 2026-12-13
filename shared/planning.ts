import { covers, periodsOn } from './hours.ts'
import { z } from 'zod'
import type { Cadence } from './worklist.ts'
import { at, now, today } from './dates.ts'
import { idSchema, type PatientSummary, type Settings } from './models.ts'

export const visitKinds = {
  'Premier bilan': { length: 45, color: 'mint' },
  Contrôle: { length: 20, color: 'blue' },
  'Pose de bagues': { length: 60, color: 'lilac' },
  Dépose: { length: 40, color: 'lilac' },
  Aligneurs: { length: 30, color: 'apricot' },
  Contention: { length: 30, color: 'rose' },
  Empreintes: { length: 30, color: 'mint' },
  Urgence: { length: 15, color: 'coral' },
  Consultation: { length: 30, color: 'blue' },
  Indisponibilité: { length: 60, color: 'gray' },
} as const
export const kinds = Object.keys(visitKinds) as (keyof typeof visitKinds)[]
export const states = {
  scheduled: 'Planifié',
  confirmed: 'Confirmé',
  waiting: 'En attente',
  seated: 'Au fauteuil',
  done: 'Terminé',
  missed: 'Absent',
  cancelled: 'Annulé',
} as const
export const statusSchema = z.enum(Object.keys(states) as (keyof typeof states)[])
export type VisitStatus = z.output<typeof statusSchema>
const daySchema = z.iso.date().refine((day) => day >= '1900-01-01' && day <= '2100-12-31')
export const visitSchema = z
  .object({
    patientId: idSchema.nullable(),
    practitionerId: z.string().min(1).max(128).nullable().default(null),
    day: daySchema,
    minute: z.number().int().min(360).max(1310),
    length: z.number().int().min(10).max(960),
    chair: z.number().int().min(1).max(6),
    kind: z.enum(kinds),
    remark: z.string().trim().max(800).default(''),
  })
  .strict()
  .refine((v) => v.minute + v.length <= 1320, { message: 'Le rendez-vous doit se terminer avant 22 h.' })
  .refine((v) => (v.kind === 'Indisponibilité') === (v.patientId === null), {
    message: 'Sélectionnez un patient pour ce rendez-vous.',
  })
export type Slot = z.output<typeof visitSchema>
export type Visit = Slot & {
  closureId?: string | null
  ticket?: number | null
  calledAt?: string | null
  familyArrival?: boolean
  id: string
  version: number
  status: VisitStatus
  arrivedAt: string | null
  startedAt: string | null
  endedAt: string | null
}
export type EventDraft = Partial<Slot> & { visit?: Visit; spanWeeks?: number }
export const taskCategories = [
  'À faire',
  'Rappel',
  'Liste d’attente',
  'Laboratoire',
  'Administratif',
  'Commande',
  'Courrier',
] as const
export const availabilitySchema = z
  .object({
    kind: z.enum(kinds).refine((k) => k !== 'Indisponibilité'),
    length: z.number().int().min(10).max(240),
    days: z.array(z.number().int().min(1).max(7)).min(1).max(7),
    earliest: z.number().int().min(360).max(1310),
    latest: z.number().int().min(370).max(1320),
    from: daySchema.or(z.literal('')).default(''),
    until: daySchema.or(z.literal('')).default(''),
    practitionerId: z.string().min(1).max(128).nullable().default(null),
  })
  .strict()
  .refine((a) => a.latest - a.earliest >= a.length, {
    message: 'Prévoyez assez de temps pour le rendez-vous dans la plage demandée.',
  })
  .refine((a) => !a.from || !a.until || a.from <= a.until, {
    message: 'Vérifiez les dates de disponibilité.',
  })
export type Availability = z.output<typeof availabilitySchema>
export const taskSchema = z
  .object({
    patientId: idSchema.nullable().default(null),
    assigneeId: z.string().min(1).max(128).nullable().default(null),
    title: z.string().trim().min(1).max(180),
    dueOn: daySchema,
    detail: z.string().trim().max(2000).default(''),
    urgent: z.boolean().default(false),
    category: z.enum(taskCategories).default('À faire'),
    availability: availabilitySchema.nullable().optional(),
  })
  .strict()
  .refine((t) => !t.availability || (t.patientId && t.category === 'Liste d’attente'), {
    message: 'Associez un patient à cette demande de rendez-vous.',
  })
export type TaskInput = z.output<typeof taskSchema>
export type Task = TaskInput & {
  id: string
  version: number
  doneAt: string | null
  startedAt?: string | null
  seriesId?: string | null
  seriesPosition?: number | null
  seriesLength?: number | null
  cadence?: Cadence | null
}
export const timeText = (minute: number) =>
  String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0')
export const timeValue = (value: string) => {
  const [h, m] = value.split(':').map(Number)
  return h * 60 + m
}
export const currentMinute = () => {
  const n = now()
  return n.hour * 60 + n.minute
}
export const isSkipped = (v: Pick<Visit, 'status'>) => v.status === 'cancelled' || v.status === 'missed'
export const isUpcoming = (v: Visit, day = today(), minute = currentMinute()) =>
  !isSkipped(v) &&
  v.status !== 'done' &&
  (v.day > day ||
    (v.day === day && (v.minute + v.length > minute || v.status === 'waiting' || v.status === 'seated')))
export const isFree = (a: Slot, b: Slot & Pick<Visit, 'status'>) =>
  isSkipped(b) ||
  a.day !== b.day ||
  a.minute >= b.minute + b.length ||
  a.minute + a.length <= b.minute ||
  (a.chair !== b.chair &&
    (!a.patientId || a.patientId !== b.patientId) &&
    (!a.practitionerId || a.practitionerId !== b.practitionerId))
export function inOpeningHours(slot: Slot, s: Settings) {
  return covers(periodsOn(s, slot.day, slot.practitionerId), slot.minute, slot.minute + slot.length)
}
export type SlotFilters = {
  weekdays?: number[]
  earliest?: number
  latest?: number
  oneChair?: boolean
  count?: number
  interval?: number
  limit?: number
  byDay?: number
  horizon?: number
  adjacent?: boolean
}
export function seriesDays(day: string, count: number, interval: number) {
  const base = at(day)
  if (!base.isValid) return []
  return Array.from({ length: count }, (_, i) => base.plus({ weeks: i * interval }).toISODate()!)
}
export function suggestSlots(
  slot: Slot,
  all: Visit[],
  s: Settings,
  skipId?: string,
  firstDay = today(),
  time = currentMinute(),
  filters: SlotFilters = {},
) {
  const start = at(slot.day < firstDay ? firstDay : slot.day)
  const result: Slot[] = []
  if (!start.isValid || slot.length < 10) return result
  const chairs = filters.oneChair
    ? [slot.chair]
    : Array.from({ length: s.chairs }, (_, i) => ((i + slot.chair - 1) % s.chairs) + 1)
  const days = new Map<string, Visit[]>()
  for (const v of all) {
    if (v.id === skipId || isSkipped(v) || v.day < firstDay) continue
    if (!days.has(v.day)) days.set(v.day, [])
    days.get(v.day)!.push(v)
  }
  const { count = 1, interval = 1, limit = 4, byDay = 2, horizon = 60 } = filters
  const end = Math.min(s.close * 60, filters.latest ?? 1320)
  for (let i = 0; i < horizon && result.length < limit; i++) {
    const d = start.plus({ days: i })
    const day = d.toISODate()!
    if (!s.workdays.includes(d.weekday) || (filters.weekdays && !filters.weekdays.includes(d.weekday)))
      continue
    const dates = count > 1 ? seriesDays(day, count, interval) : [day]
    if (dates.at(-1)! > '2100-12-31') break
    const available = dates.map((date) => periodsOn(s, date, slot.practitionerId))
    const relevant = dates.flatMap((date) => days.get(date) ?? [])
    let found = 0
    const min = Math.max(
      s.open * 60,
      day === firstDay ? Math.ceil(time / 5) * 5 : 0,
      filters.earliest ?? 0,
    )
    for (
      let minute = Math.ceil(min / 5) * 5;
      minute + slot.length <= end && found < byDay && result.length < limit;
      minute += 5
    ) {
      if (!available.every((periods) => covers(periods, minute, minute + slot.length))) continue
      const chair = chairs.find((c) => {
        if (
          filters.adjacent &&
          !relevant.some(
            (v) =>
              v.day === day &&
              v.patientId &&
              v.chair === c &&
              (v.minute + v.length === minute || v.minute === minute + slot.length),
          )
        )
          return false
        return relevant.every((v) => isFree({ ...slot, day: v.day, minute, chair: c }, v))
      })
      if (!chair) continue
      result.push({ ...slot, minute, chair, day })
      found++
      minute += Math.max(30, slot.length) - 5
    }
  }
  return result
}
export type Recall = { patient: PatientSummary; reason: string; day: string; priority: number }
export function recalls(
  patients: PatientSummary[],
  visits: Visit[],
  day = today(),
  minute = currentMinute(),
  deferred = false,
): Recall[] {
  const upcoming = new Set<string | null>(),
    last = new Map<string, Visit>()
  for (const v of visits) {
    if (!v.patientId) continue
    if (isUpcoming(v, day, minute)) upcoming.add(v.patientId)
    const previous = last.get(v.patientId)
    if (
      v.day <= day &&
      (!previous || v.day > previous.day || (v.day === previous.day && v.minute > previous.minute))
    )
      last.set(v.patientId, v)
  }
  const output: Recall[] = []
  for (const p of patients) {
    if (p.archivedAt || p.stage === 'completed' || upcoming.has(p.id)) continue
    if (!!(p.lastCall?.resumeOn && p.lastCall.resumeOn > day) !== deferred) continue
    const v = last.get(p.id)
    if (v && isSkipped(v))
      output.push({
        patient: p,
        reason: v.status === 'missed' ? 'Rendez-vous manqué' : 'À reprogrammer',
        day: v.day,
        priority: 0,
      })
    else if (p.nextCheck && p.nextCheck <= day)
      output.push({ patient: p, reason: 'Contrôle à prévoir', day: p.nextCheck, priority: 1 })
    else if (['active', 'retention'].includes(p.stage) && !p.nextCheck)
      output.push({
        patient: p,
        reason: 'Sans prochain rendez-vous',
        day: v?.day || p.createdAt.slice(0, 10),
        priority: 2,
      })
  }
  return output.sort((a, b) => a.priority - b.priority || a.day.localeCompare(b.day))
}
