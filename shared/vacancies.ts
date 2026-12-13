import { at } from './dates.ts'
import { gaps, periodsOn } from './hours.ts'
import { blockedStarts, type Passages } from './passages.ts'
import type { Settings } from './models.ts'
import { fitsPreference, standardAvailability } from './offers.ts'
import {
  inOpeningHours,
  isFree,
  isSkipped,
  type Availability,
  type Slot,
  type Task,
  type Visit,
} from './planning.ts'

export type Room = { chair: number; practitionerId: string }
export type Picked = Room & { day: string; minute: number }
export type Start = { day: string; minute: number; options: Room[] }
export type DayChoices = { day: string; starts: Start[] }
export type VacancyQuery = Pick<
  Availability,
  'length' | 'earliest' | 'latest' | 'days' | 'from' | 'until'
> & {
  doctors: string[]
  passages?: Passages | null
  chair?: number
  patientId?: string | null
}

export const finalDay = '2100-12-31'
export function vacancyWeek(
  first: string,
  query: VacancyQuery,
  settings: Settings,
  visits: Visit[],
  today: string,
  minute: number,
): DayChoices[] {
  const { length, earliest, latest, doctors, chair, patientId, from, until, days } = query
  const date = at(first)
  if (!date.isValid || first > finalDay) return []
  const dateEnd = date.plus({ days: 6 }).toISODate()!
  const active = visits.filter((v) => v.day >= first && v.day <= dateEnd && !isSkipped(v))
  const chairs = Array.from({ length: settings.chairs }, (_, i) => i + 1).filter(
    (n) => !chair || chair === n,
  )
  const week: DayChoices[] = []
  for (let i = 0; i < 7; i++) {
    const current = date.plus({ days: i })
    const day = current.toISODate()!
    if (day > finalDay) break
    const starts: Start[] = []
    week.push({ day, starts })
    if (day < today || (from && day < from) || (until && day > until) || !days.includes(current.weekday))
      continue
    const min = Math.max(earliest, day === today ? minute + 1 : 0)
    if (min + length > latest) continue
    const events = active.filter((v) => v.day === day).sort((a, b) => a.minute - b.minute)
    const byTime = new Map<number, Room[]>()
    // Sweep each practitioner/chair pair independently. Overlapping time choices
    // are alternatives and must not be added together as bookable capacity.
    for (const practitionerId of new Set(doctors)) {
      const periods = periodsOn(settings, day, practitionerId)
      const reserved = events
        .filter((v) => v.practitionerId === practitionerId)
        .flatMap((v) => blockedStarts(v, query))
      for (const chair of chairs) {
        // The chair and the patient remain busy for the entire appointment,
        // even when a practitioner moves between several chairs.
        const busy = events
          .filter((v) => v.chair === chair || (patientId && v.patientId === patientId))
          .map((v) => ({ start: v.minute - length + 1, end: v.minute + v.length }))
          .concat(reserved)
          .sort((a, b) => a.start - b.start)
        const place = { chair, practitionerId }
        for (const work of periods) {
          const left = Math.max(min, work.start),
            right = Math.min(latest, work.end)
          if (left + length > right) continue
          for (const gap of gaps(busy, left, right - length + 1)) {
            for (let t = Math.ceil(gap.start / 5) * 5; t < gap.end; t += 5) {
              const options = byTime.get(t)
              if (options) options.push(place)
              else byTime.set(t, [place])
            }
          }
        }
      }
    }
    for (const [minute, options] of byTime) starts.push({ day, minute, options })
    starts.sort((a, b) => a.minute - b.minute)
  }
  return week
}

export function asChoice(start: Start, preferred?: Room): Picked {
  const { day, minute, options } = start
  const place = (preferred && options.find((o) => sameRoom(o, preferred))) ?? options[0]
  return { day, minute, ...place }
}
export const sameRoom = (a: Room, b: Room) =>
  a.chair === b.chair && a.practitionerId === b.practitionerId
export const sameStart = (a: { day: string; minute: number }, b: { day: string; minute: number }) =>
  a.day === b.day && a.minute === b.minute

export function matchQueue(slot: Slot, tasks: Task[], visits: Visit[]) {
  const dayVisits = visits.filter((v) => v.day === slot.day)
  return tasks.filter((t) => {
    if (
      !t.patientId ||
      t.doneAt ||
      t.category !== 'Liste d’attente' ||
      (slot.patientId && slot.patientId !== t.patientId)
    )
      return false
    return (
      fitsPreference(slot, t.availability || standardAvailability) &&
      dayVisits.every((v) => isFree({ ...slot, patientId: t.patientId }, v))
    )
  })
}
export function stillOpen(
  slot: Slot,
  settings: Settings,
  doctors: string[],
  visits: Visit[],
  today: string,
  minute: number,
) {
  return (
    (slot.day > today || (slot.day === today && slot.minute > minute)) &&
    !!slot.practitionerId &&
    doctors.includes(slot.practitionerId) &&
    slot.chair <= settings.chairs &&
    inOpeningHours(slot, settings) &&
    visits.every((v) => isFree(slot, v))
  )
}
