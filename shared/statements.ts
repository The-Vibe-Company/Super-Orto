import { at, today } from './dates.ts'
import type { AccountLine } from './finance.ts'
import type { PatientSummary } from './models.ts'

export const ageLabels = [
  'À venir',
  'Aujourd’hui',
  '1 à 30 jours',
  '31 à 60 jours',
  '61 à 90 jours',
  'Plus de 90 jours',
] as const
function agingGroup(day: string, reference: string) {
  if (day > reference) return 0
  if (day === reference) return 1
  const days = at(reference).diff(at(day), 'days').days
  return days <= 30 ? 2 : days <= 60 ? 3 : days <= 90 ? 4 : 5
}
export function consolidate(lines: AccountLine[], date = today()) {
  const accepted = lines.filter((l) => l.quote.status === 'accepted')
  const aging: number[] = ageLabels.map(() => 0)
  const open = accepted
    .flatMap((l) => l.schedule.filter((d) => d.left > 0).map((d) => ({ ...d, quote: l.quote })))
    .sort((a, b) => a.date.localeCompare(b.date) || a.quote.number - b.quote.number)
  for (const d of open) aging[agingGroup(d.date, date)] += d.left
  const sum = (key: 'total' | 'balance' | 'paid') => accepted.reduce((t, l) => t + l[key], 0)
  const payments = accepted
    .flatMap((l) => l.payments.map((p) => ({ ...p, quote: l.quote })))
    .sort((a, b) => b.date.localeCompare(a.date) || b.number - a.number)
  const late = aging.slice(2).reduce((a, b) => a + b, 0)
  return {
    lines: accepted,
    open,
    payments,
    aging,
    total: sum('total'),
    paid: sum('paid'),
    balance: sum('balance'),
    late,
    due: late + aging[1],
  }
}

export function statements(lines: AccountLine[], patients: PatientSummary[], date = today()) {
  const groups = new Map<string, AccountLine[]>()
  for (const l of lines) {
    if (l.quote.status !== 'accepted') continue
    const pid = l.quote.patientId
    const group = groups.get(pid) ?? []
    group.push(l)
    groups.set(pid, group)
  }
  return patients
    .flatMap((patient) => {
      const entries = groups.get(patient.id)
      if (!entries?.length) return []
      return [{ patient, ...consolidate(entries, date) }]
    })
    .sort(
      (a, b) =>
        b.late - a.late ||
        b.due - a.due ||
        b.balance - a.balance ||
        a.patient.lastName.localeCompare(b.patient.lastName, 'fr'),
    )
}
export type Statement = ReturnType<typeof statements>[number]

export function oldestFirst(lines: AccountLine[], total: number) {
  const result: Record<string, number> = {}
  if (!Number.isSafeInteger(total) || total <= 0) return result
  let remaining = total
  for (const d of consolidate(lines).open) {
    if (remaining <= 0) break
    const part = Math.min(remaining, d.left)
    result[d.quote.id] = (result[d.quote.id] ?? 0) + part
    remaining -= part
  }
  return result
}
