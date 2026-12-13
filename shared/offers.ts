import { periodsOn, covers } from './hours.ts'
import { plannedPassages } from './reasons.ts'
import { z } from 'zod'
import { at, today } from './dates.ts'
import { idSchema, versionSchema, type Settings } from './models.ts'
import {
  currentMinute,
  inOpeningHours,
  isFree,
  isSkipped,
  visitSchema,
  type Availability,
  type Slot,
  type Task,
  type Visit,
} from './planning.ts'
export const taskRefSchema = z.object({ id: idSchema, version: versionSchema }).strict()
export type TaskRef = z.output<typeof taskRefSchema>
export const offerSchema = z
  .object({
    linkId: idSchema,
    patientId: idSchema,
    task: taskRefSchema.optional(),
    hours: z.union([z.literal(12), z.literal(24), z.literal(48), z.literal(72)]),
    choices: z.array(visitSchema).min(1).max(3),
  })
  .strict()
  .refine(
    (o) =>
      o.choices.every(
        (c) =>
          c.patientId === o.patientId &&
          !c.remark &&
          c.kind === o.choices[0].kind &&
          c.length === o.choices[0].length,
      ) && new Set(o.choices.map((c) => c.day + '/' + c.minute)).size === o.choices.length,
    { message: 'Vérifiez le patient, le motif, la durée et les horaires de la proposition.' },
  )
export const offerStates = {
  open: 'En attente',
  booked: 'Réservée',
  revoked: 'Retirée',
  declined: 'Déclinée',
  expired: 'Expirée',
} as const
export type VisitOffer = {
  id: string
  linkId: string
  patientId: string
  taskId: string | null
  taskVersion: number | null
  choices: Slot[]
  createdAt: string
  expiresAt: string
  bookedVisit: string | null
  status: keyof typeof offerStates
}
export type PublicOffer = {
  id: string
  ref: string
  expiresAt: string
  choices: { index: number; day: string; minute: number; length: number }[]
}
export const standardAvailability: Availability = {
  kind: 'Contrôle',
  length: 20,
  earliest: 360,
  latest: 1320,
  from: '',
  until: '',
  practitionerId: null,
  days: [1, 2, 3, 4, 5, 6, 7],
}
export function fitsPreference(slot: Slot, p: Availability) {
  return (
    slot.length === p.length &&
    slot.kind === p.kind &&
    (!p.from || slot.day >= p.from) &&
    (!p.until || slot.day <= p.until) &&
    p.days.includes(at(slot.day).weekday) &&
    slot.minute >= p.earliest &&
    slot.minute + p.length <= p.latest &&
    (!p.practitionerId || p.practitionerId === slot.practitionerId)
  )
}
// Find the first usable part of each cancelled visit, even if the patient can only make the last 20 minutes.
export function openings(
  task: Task,
  visits: Visit[],
  s: Settings,
  day = today(),
  time = currentMinute(),
) {
  if (task.doneAt || !task.patientId || task.category !== 'Liste d’attente') return []
  const a = task.availability || standardAvailability
  const possible: { source: string; slot: Slot }[] = []
  const seen = new Set<string>()
  const eligible = visits.filter(
    (v) =>
      v.status === 'cancelled' &&
      v.patientId &&
      v.patientId !== task.patientId &&
      v.day >= day &&
      v.chair <= s.chairs &&
      v.length >= a.length,
  )
  for (const v of eligible) {
    const sameDay = visits.filter((item) => item.day === v.day && !isSkipped(item))
    const start = Math.max(v.minute, a.earliest, s.open * 60, v.day === day ? time + 1 : 0)
    for (let minute = Math.ceil(start / 5) * 5; minute + a.length <= v.minute + v.length; minute += 5) {
      const slot: Slot = {
        day: v.day,
        minute,
        chair: v.chair,
        patientId: task.patientId,
        practitionerId: a.practitionerId || v.practitionerId,
        passages:
          a.practitionerId || v.practitionerId ? plannedPassages(s, a.kind, a.length) : undefined,
        kind: a.kind,
        length: a.length,
        remark: '',
      }
      if (!fitsPreference(slot, a) || !inOpeningHours(slot, s) || !sameDay.every((b) => isFree(slot, b)))
        continue
      const key = v.day + '/' + minute
      if (!seen.has(key)) {
        seen.add(key)
        possible.push({ source: v.id, slot })
      }
      break
    }
  }
  return possible.sort((x, y) => x.slot.day.localeCompare(y.slot.day) || x.slot.minute - y.slot.minute)
}
export function findOptions(
  patientId: string,
  availability: Availability,
  visits: Visit[],
  settings: Settings,
  firstDay = today(),
  time = currentMinute(),
) {
  const a = availability
  const result: Slot[] = []
  const initial = at(a.from && a.from > firstDay ? a.from : firstDay)
  const chairs = Array.from({ length: settings.chairs }, (_, i) => i + 1)
  for (let n = 0; n < 100 && result.length < 8; n++) {
    const current = initial.plus({ days: n })
    const day = current.toISODate()!
    if (!day || (a.until && day > a.until)) break
    if (!settings.workdays.includes(current.weekday) || !a.days.includes(current.weekday)) continue
    const relevant = visits.filter((v) => v.day === day && !isSkipped(v))
    const start = Math.max(settings.open * 60, a.earliest, day === firstDay ? time + 1 : 0)
    const stop = Math.min(settings.close * 60, a.latest)
    const periods = periodsOn(settings, day, a.practitionerId)
    let half = -1
    for (
      let minute = Math.ceil(start / 5) * 5;
      minute + a.length <= stop && result.length < 8;
      minute += 5
    ) {
      const period = minute < 720 ? 0 : 1
      if (half === period || !covers(periods, minute, minute + a.length)) continue
      const slot: Slot = {
        day,
        minute,
        length: a.length,
        chair: 1,
        patientId,
        practitionerId: a.practitionerId,
        passages: a.practitionerId ? plannedPassages(settings, a.kind, a.length) : undefined,
        remark: '',
        kind: a.kind,
      }
      const chair = chairs.find((c) => relevant.every((v) => isFree({ ...slot, chair: c }, v)))
      if (!chair) continue
      result.push({ ...slot, chair })
      half = period
    }
  }
  return result
}
