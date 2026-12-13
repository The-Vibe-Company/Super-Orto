import { z } from 'zod'
import { at, today, now, atMinute } from './dates.ts'
import type { Settings } from './models.ts'
import { isSkipped, type Visit } from './planning.ts'

const days = z.array(z.number().int().min(1).max(7)).min(1).max(7)
export const closureSchema = z
  .object({
    label: z.string().trim().min(1).max(90),
    from: z.iso.date().refine((d) => d >= today() && d <= '2100-12-31'),
    until: z.iso.date().refine((d) => d <= '2100-12-31'),
    start: z.number().int().min(360).max(1310),
    end: z.number().int().min(370).max(1320),
    weekdays: days,
    chairs: z.array(z.number().int().min(1).max(6)).min(1).max(6),
  })
  .strict()
  .refine((c) => c.end - c.start >= 10, { message: 'Prévoyez au moins 10 minutes.' })
  .refine((c) => c.from <= c.until && at(c.until).diff(at(c.from), 'days').days < 90, {
    message: 'La période doit durer entre 1 et 90 jours.',
  })
export type Closure = z.output<typeof closureSchema>
export function closureDays(c: Closure) {
  const start = at(c.from)
  if (!start.isValid || !at(c.until).isValid) return []
  const output: string[] = []
  for (let i = 0; i < 90; i++) {
    const date = start.plus({ days: i })
    const day = date.toISODate()!
    if (day > c.until) break
    if (c.weekdays.includes(date.weekday)) output.push(day)
  }
  return output
}

export function conflictsFor(c: Closure, visits: Visit[]) {
  const days = new Set(closureDays(c))
  return visits.filter(
    (v) =>
      !isSkipped(v) &&
      days.has(v.day) &&
      c.chairs.includes(v.chair) &&
      v.minute < c.end &&
      v.minute + v.length > c.start,
  )
}

export function dayLoad(day: string, list: Visit[], settings: Settings, chairCount = settings.chairs) {
  const open = settings.workdays.includes(at(day).weekday)
  const window = (start: number, end: number) =>
    Math.max(0, Math.min(end, settings.close * 60) - Math.max(start, settings.open * 60))
  const duration = (start: number, end: number) =>
    !open
      ? 0
      : settings.lunch
        ? window(start, Math.min(720, end)) + window(Math.max(840, start), end)
        : window(start, end)
  const capacity = duration(0, 1440) * chairCount
  let used = 0,
    blocked = 0,
    appointments = 0,
    blocks = 0
  for (const v of list) {
    if (isSkipped(v) || v.day !== day) continue
    if (v.patientId) {
      appointments++
      used += duration(v.minute, v.minute + v.length)
    } else {
      blocks++
      blocked += duration(v.minute, v.minute + v.length)
    }
  }
  return { capacity, used, blocked, appointments, blocks }
}

export type CalendarEntry = Pick<Visit, 'day' | 'minute' | 'length' | 'id'> & { blocked?: boolean }
export function iCalendar(events: CalendarEntry[]) {
  const pattern = "yyyyLLdd'T'HHmmss'Z'"
  const stamp = now().toUTC().toFormat(pattern)
  // Keep the exported calendar neutral on shared devices.
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Super Orto//Planning//FR',
    'CALSCALE:GREGORIAN',
    ...events.flatMap((v) => {
      const time = atMinute(v.day, v.minute).toUTC()
      return [
        'BEGIN:VEVENT',
        'UID:' + v.id + '@super-orto',
        'DTSTAMP:' + stamp,
        'DTSTART:' + time.toFormat(pattern),
        'DTEND:' + time.plus({ minutes: v.length }).toFormat(pattern),
        'SUMMARY:' + (v.blocked ? 'Indisponibilité' : 'Rendez-vous au cabinet'),
        'CLASS:PRIVATE',
        'END:VEVENT',
      ]
    }),
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
