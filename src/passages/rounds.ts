import { doctorTimes, doctorMinutes } from '../../shared/passages.ts'
import { isSkipped, type Visit } from '../../shared/planning.ts'
import { periodsOn, type Period } from '../../shared/hours.ts'
import type { Member, Settings } from '../../shared/models.ts'

export type Round = Period & {
  visit: Visit
  chair: number
  part: number
  total: number
  order: number
}
export type Rounds = ReturnType<typeof roundsFor>
export function roundsFor(
  all: Visit[],
  day: string,
  practitionerId: string,
  team: Member[],
  settings: Settings,
) {
  const valid = new Set(team.filter((m) => m.role !== 'assistant').map((m) => m.id))
  const visits = all
    .filter((v) => v.day === day && !isSkipped(v))
    .sort((a, b) => a.minute - b.minute || a.chair - b.chair)
  const periods = periodsOn(settings, day, practitionerId)
  const office = periodsOn(settings, day)
  const chosen = visits.filter((v) => v.practitionerId === practitionerId)
  const missing = visits.filter(
    (v) => v.patientId && (!v.practitionerId || !valid.has(v.practitionerId)),
  )
  const assigned = chosen.filter((v) => v.patientId)
  const block = chosen.filter((v) => !v.patientId).reduce((n, v) => n + v.length, 0)
  const chairMinutes = assigned.reduce((n, v) => n + v.length, 0)
  const practitionerMinutes = assigned.reduce((n, v) => n + doctorMinutes(v), 0)
  const sequence: Round[] = chosen
    .flatMap((visit, order) => {
      const parts = doctorTimes(visit)
      return parts.map((p, part) => ({
        ...p,
        visit,
        chair: visit.chair,
        part: part + 1,
        total: parts.length,
        order: order + 1,
      }))
    })
    .sort((a, b) => a.start - b.start || a.end - b.end || a.chair - b.chair)
  const chairs = Array.from(
    { length: Math.max(settings.chairs, ...visits.map((v) => v.chair)) },
    (_, i) => i + 1,
  )
  const start =
    Math.floor(
      Math.min(60 * settings.open, ...visits.map((v) => v.minute), ...periods.map((p) => p.start)) / 60,
    ) * 60
  const end =
    Math.ceil(
      Math.max(
        60 * settings.close,
        ...visits.map((v) => v.minute + v.length),
        ...periods.map((p) => p.end),
      ) / 60,
    ) * 60
  return {
    day,
    visits,
    chosen,
    assigned,
    missing,
    practitionerId,
    periods,
    office,
    sequence,
    chairs,
    start,
    end,
    chairMinutes,
    practitionerMinutes,
    block,
  }
}
export const contains = (v: Period, minute: number) => v.start <= minute && minute < v.end
export function stepAt(board: Rounds, minute: number) {
  const { sequence } = board
  const index = sequence.findIndex((p) => contains(p, minute))
  const current = sequence[index]
  const next = sequence.find((p) => p.start > minute)
  const previous = sequence.findLast((p) => p.end <= minute)
  return { current, next, previous, index }
}
export function cursorFor(board: Rounds, now: number | null) {
  const { sequence, start, end } = board
  if (now !== null && start <= now && now < end && sequence.some((p) => p.end > now)) return now
  return sequence[0]?.start ?? start
}
export function focusPart(board: Rounds, chair: number, minute: number) {
  const list = board.sequence.filter((p) => p.chair === chair)
  return list.find((p) => p.end > minute) ?? list.at(-1)
}
export function viewingWindow(board: Rounds, minute: number, span: number): Period {
  if (span <= 0 || span >= board.end - board.start) return { start: board.start, end: board.end }
  const start = Math.max(
    board.start,
    Math.min(board.end - span, Math.floor((minute - span / 2) / 15) * 15),
  )
  return { start, end: start + span }
}
