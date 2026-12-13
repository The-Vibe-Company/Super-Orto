import { openMinutes, periodsOn, weekdayPeriods } from './hours.ts'
import { at, formatDay, today } from './dates.ts'
import { type Ledger, net } from './finance.ts'
import { isSkipped, type Visit } from './planning.ts'
import type { PatientSummary, Settings } from './models.ts'

export type Period = { from: string; to: string }
export function trailing(count: number, last = today()): Period {
  return {
    from: at(last)
      .minus({ days: count - 1 })
      .toISODate()!,
    to: last,
  }
}
export const periodSize = ({ from, to }: Period) => Math.round(at(to).diff(at(from), 'days').days) + 1
export const shiftPeriod = ({ from, to }: Period, d: number): Period => ({
  from: at(from).plus({ days: d }).toISODate()!,
  to: at(to).plus({ days: d }).toISODate()!,
})
export const periodLabel = ({ from, to }: Period) =>
  from === to ? formatDay(from) : formatDay(from, 'dd LLL yyyy') + ' – ' + formatDay(to, 'dd LLL yyyy')
export function minutesOpen(settings: Settings, start: number, end: number, day?: string) {
  return openMinutes(
    day ? periodsOn(settings, day) : weekdayPeriods(settings, settings.workdays[0]),
    start,
    end,
  )
}
export const ratio = (part: number, total: number) =>
  total > 0 ? Math.round((part * 100) / total) : null
export const percent = (n: number | null) => (n === null ? '—' : n + ' %')
export const hours = (n: number) =>
  Math.floor(n / 60) + ' h' + (n % 60 ? ' ' + String(n % 60).padStart(2, '0') : '')
export function breakdown(labels: string[]) {
  const map = new Map<string, number>()
  for (const label of labels) map.set(label, (map.get(label) || 0) + 1)
  return Array.from(map, ([label, count]) => ({ label, count })).sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label, 'fr'),
  )
}
export type TimelinePoint = Period & {
  done: number
  planned: number
  missed: number
  cancelled: number
  amount: number
}
export function groupPoints(days: TimelinePoint[], width: number) {
  const series: TimelinePoint[] = []
  for (let i = 0; i < days.length; i += width) {
    const span = days.slice(i, i + width)
    const p = { ...span[0], to: span[span.length - 1].to }
    for (const d of span.slice(1)) {
      p.done += d.done
      p.planned += d.planned
      p.missed += d.missed
      p.cancelled += d.cancelled
      p.amount += d.amount
    }
    series.push(p)
  }
  return series
}
type Data = {
  settings: Settings
  visits: Visit[]
  patients: PatientSummary[]
  ledger: Ledger
  practitioner?: string
}
export function activity(
  { settings, visits, patients, ledger, practitioner = '' }: Data,
  period: Period,
) {
  const { from, to } = period
  const inside = (d: string) => d >= from && d <= to
  const size = periodSize(period)
  if (!Number.isFinite(size) || size < 1 || size > 366)
    throw new Error('Choisissez une période de 1 à 366 jours.')
  const days: TimelinePoint[] = [],
    open = new Set<string>()
  let current = at(from)
  for (let i = 0; i < size; i++) {
    const date = current.toISODate()!
    if (settings.workdays.includes(current.weekday)) open.add(date)
    days.push({ from: date, to: date, done: 0, planned: 0, cancelled: 0, missed: 0, amount: 0 })
    current = current.plus({ days: 1 })
  }
  const byDay = new Map(days.map((d) => [d.from, d]))
  const capacity = [...open].reduce((sum, day) => sum + minutesOpen(settings, 0, 1440, day), 0)
  const chairs = Array.from({ length: settings.chairs }, (_, index) => ({
    chair: index + 1,
    available: capacity,
    booked: 0,
    blocked: 0,
  }))
  let outside = 0,
    wait = 0,
    waitSamples = 0
  const visitsInPeriod = visits.filter((v) => inside(v.day))
  const appointments = visitsInPeriod.filter(
    (v) =>
      v.patientId &&
      (!practitioner ||
        (practitioner === 'none' ? !v.practitionerId : v.practitionerId === practitioner)),
  )
  const kept = appointments.filter((v) => !isSkipped(v))
  const done = kept.filter((v) => v.status === 'done')
  const missed = appointments.filter((v) => v.status === 'missed').length
  const cancelled = appointments.filter((v) => v.status === 'cancelled').length
  for (const v of visitsInPeriod) {
    if (isSkipped(v)) continue
    const chair = chairs[v.chair - 1]
    const within =
      chair && open.has(v.day) ? minutesOpen(settings, v.minute, v.minute + v.length, v.day) : 0
    if (!v.patientId) {
      if (chair) {
        chair.available -= within
        chair.blocked += within
      }
    } else {
      if (chair) chair.booked += within
      outside += v.length - within
    }
  }
  for (const v of appointments) {
    const d = byDay.get(v.day)!
    if (v.status === 'done' || v.status === 'missed' || v.status === 'cancelled') d[v.status]++
    else d.planned++
    if ((v.status === 'done' || v.status === 'seated') && v.arrivedAt && v.startedAt) {
      const seconds = (Date.parse(v.startedAt) - Date.parse(v.arrivedAt)) / 1000
      if (seconds >= 0) {
        waitSamples++
        wait += seconds
      }
    }
  }
  const available = chairs.reduce((sum, c) => sum + c.available, 0),
    booked = chairs.reduce((sum, c) => sum + c.booked, 0)
  const payments = ledger.payments.filter((p) => inside(p.date))
  for (const p of payments) byDay.get(p.date)!.amount += p.amount
  const created = patients.filter((p) => inside(at(p.createdAt).toISODate()!))
  const quotes = ledger.quotes.filter((q) => inside(q.date))
  const accepted = quotes.filter((q) => q.status === 'accepted').length
  const decisions = accepted + quotes.filter((q) => q.status === 'declined').length
  const types = breakdown(done.map((v) => v.kind))
  const startingHours = breakdown(
    kept.map((v) => String(Math.floor(v.minute / 60)).padStart(2, '0') + ' h'),
  )
  return {
    period,
    days,
    openDays: open.size,
    chairs,
    available,
    booked,
    outside,
    occupancy: ratio(booked, available),
    appointments: appointments.length,
    kept: kept.length,
    done: done.length,
    missed,
    cancelled,
    absence: ratio(missed, done.length + missed),
    unique: new Set(done.map((v) => v.patientId)).size,
    created: created.length,
    amount: net(payments),
    payments,
    newAssessments: done.filter((v) => v.kind === 'Premier bilan').length,
    wait: waitSamples ? Math.round(wait / 60 / waitSamples) : null,
    waitSamples,
    accepted,
    decisions,
    acceptance: ratio(accepted, decisions),
    quotes: quotes.length,
    types,
    startingHours,
  }
}
export type Metrics = ReturnType<typeof activity>
