import { z } from 'zod'
import type { Settings } from './models.ts'
import { at } from './dates.ts'

export const weekNames = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']
const span = z
  .object({
    start: z.number().int().min(360).max(1310).multipleOf(5),
    end: z.number().int().min(370).max(1320).multipleOf(5),
  })
  .strict()
  .refine((v) => v.end - v.start >= 10, { message: 'Une plage doit durer au moins dix minutes.' })
export const daySchema = z
  .array(span)
  .max(3)
  .refine((rows) => rows.every((r, i) => i === 0 || rows[i - 1].end < r.start), {
    message: 'Prévoyez une coupure entre deux plages et vérifiez leur ordre.',
  })
export const weekSchema = z
  .array(daySchema)
  .length(7)
  .refine((week) => week.some((day) => day.length), {
    message: 'Choisissez au moins un jour d’ouverture.',
  })
export type Period = z.output<typeof span>
export type Week = z.output<typeof weekSchema>
export function basicPeriods(hours: Pick<Settings, 'open' | 'close' | 'lunch'>): Period[] {
  const start = hours.open * 60,
    end = hours.close * 60
  return hours.lunch
    ? [
        { start, end: Math.min(720, end) },
        { start: Math.max(840, start), end },
      ].filter((p) => p.start < p.end)
    : [{ start, end }]
}
export function regularWeek(s: Settings): Week {
  return weekNames.map((_, i) => (s.workdays.includes(i + 1) ? basicPeriods(s) : []))
}
export function weekBounds(week: Week) {
  const spans = week.flat()
  const workdays = week.flatMap((rows, i) => (rows.length ? [i + 1] : []))
  return {
    workdays,
    open: spans.length ? Math.floor(Math.min(...spans.map((p) => p.start)) / 60) : 9,
    close: spans.length ? Math.ceil(Math.max(...spans.map((p) => p.end)) / 60) : 18,
  }
}
export function weekdayPeriods(settings: Settings, weekday: number): Period[] {
  if (settings.week) return settings.week[weekday - 1] ?? []
  return settings.workdays.includes(weekday) ? basicPeriods(settings) : []
}
export function periodsOn(settings: Settings, day: string, person?: string | null): Period[] {
  const weekday = at(day).weekday
  const office = weekdayPeriods(settings, weekday)
  const staff = findSchedule(settings, person)
  if (!office.length || !staff) return office
  const own = staff.week ? intersection(office, staff.week[weekday - 1] ?? []) : office
  const away = absencesOn(staff, day).sort((a, b) => a.start - b.start)
  return away.length ? own.flatMap((period) => gaps(away, period.start, period.end)) : own
}
export const covers = (periods: Period[], start: number, end: number) =>
  periods.some((p) => start >= p.start && end <= p.end)
export const openMinutes = (periods: Period[], start = 0, end = 1440) =>
  periods.reduce((sum, p) => sum + Math.max(0, Math.min(p.end, end) - Math.max(p.start, start)), 0)
export function gaps(periods: Period[], start: number, end: number): Period[] {
  let point = start
  const result: Period[] = []
  for (const p of periods) {
    if (p.end <= point) continue
    if (p.start >= end) break
    if (point < p.start) result.push({ start: point, end: p.start })
    point = p.end
  }
  if (point < end) result.push({ start: point, end })
  return result
}

export type ScheduledItem = {
  id: string
  version: number
  day: string
  minute: number
  length: number
  status: string
  patientId: string | null
  practitionerId: string | null
}
export function displacedBy<T extends ScheduledItem>(
  visits: T[],
  before: Settings,
  after: Settings,
  day: string,
): T[] {
  return visits.filter((v) => {
    if (
      !v.patientId ||
      v.day < day ||
      !['scheduled', 'confirmed', 'waiting', 'seated'].includes(v.status)
    )
      return false
    const to = v.minute + v.length
    return (
      (duringAbsence(after, v) && !duringAbsence(before, v)) ||
      (covers(periodsOn(before, v.day, v.practitionerId), v.minute, to) &&
        !covers(periodsOn(after, v.day, v.practitionerId), v.minute, to))
    )
  })
}

const date = z.iso.date().refine((s) => s >= '1900-01-01' && s <= '2100-12-31')
export const absenceSchema = z
  .object({
    id: z.uuid(),
    from: date,
    until: date,
    start: z.number().int().min(360).max(1310).multipleOf(5),
    end: z.number().int().min(370).max(1320).multipleOf(5),
  })
  .strict()
  .refine(
    ({ from, until }) => until >= from && Date.parse(until) - Date.parse(from) < 366 * 86400000,
    'Choisissez une période de 1 à 366 jours.',
  )
  .refine((s) => s.end - s.start >= 10, 'Une absence doit durer au moins dix minutes.')
export type Absence = z.output<typeof absenceSchema>
export function intersectAbsences(a: Absence, b: Absence) {
  return a.from <= b.until && b.from <= a.until && a.start < b.end && b.start < a.end
}
export const staffHoursSchema = z
  .object({
    week: weekSchema.nullable(),
    absences: z.array(absenceSchema).max(120, 'Conservez au maximum 120 absences par membre.'),
  })
  .strict()
  .refine(
    ({ absences }) =>
      absences.every((a, i) =>
        absences.slice(0, i).every((b) => a.id !== b.id && !intersectAbsences(a, b)),
      ),
    'Deux absences se superposent.',
  )
export type StaffHours = z.output<typeof staffHoursSchema>
export type Presence = StaffHours & { userId: string }
export const findSchedule = (s: Settings, person?: string | null) =>
  person ? s.staff?.find((m) => m.userId === person) : undefined
export function replaceSchedule(s: Settings, entry: Presence): Settings {
  const staff = (s.staff ?? []).filter((m) => m.userId !== entry.userId)
  if (entry.week || entry.absences.length) staff.push(entry)
  return { ...s, staff }
}
export function absencesOn(staff: StaffHours | undefined, day: string) {
  return (staff?.absences || []).filter((a) => a.from <= day && a.until >= day)
}
export function duringAbsence(
  s: Settings,
  slot: Pick<ScheduledItem, 'practitionerId' | 'day' | 'minute' | 'length'>,
) {
  return absencesOn(findSchedule(s, slot.practitionerId), slot.day).some(
    (a) => slot.minute < a.end && slot.minute + slot.length > a.start,
  )
}
export function intersection(a: Period[], b: Period[]): Period[] {
  const result: Period[] = []
  for (const p of a)
    for (const q of b) {
      const start = Math.max(p.start, q.start),
        end = Math.min(p.end, q.end)
      if (start < end) result.push({ start, end })
    }
  return result
}
