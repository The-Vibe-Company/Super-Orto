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
export function periodsOn(settings: Settings, day: string): Period[] {
  return weekdayPeriods(settings, at(day).weekday)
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
      covers(periodsOn(before, v.day), v.minute, to) && !covers(periodsOn(after, v.day), v.minute, to)
    )
  })
}
