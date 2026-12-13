import { today } from './dates.ts'
import { currentMinute, type Visit } from './planning.ts'
export const callSeconds = 180
export const ticketNumber = (n: number) => 'A' + String(n).padStart(2, '0')
export function canArrive(
  v: Pick<Visit, 'day' | 'minute' | 'status'>,
  day = today(),
  time = currentMinute(),
) {
  return (
    (v.status === 'scheduled' || v.status === 'confirmed') &&
    v.day === day &&
    time >= v.minute - 30 &&
    time <= v.minute + 20
  )
}
export function callActive(calledAt?: string | null, instant = Date.now()) {
  return !!calledAt && new Date(calledAt).valueOf() + callSeconds * 1000 > instant
}
export type DisplayLink = { id: string; expiresAt: string }
export type DisplayTicket = { ticket: number; chair: number; calledAt: string }
export type DisplayView = { calls: DisplayTicket[] }

export function chairBusy(visits: Visit[], chair: number, instant = Date.now()) {
  return visits.find(
    (v) =>
      v.chair === chair &&
      (v.status === 'seated' || (v.status === 'waiting' && callActive(v.calledAt, instant))),
  )
}
export function otherChairStatus(visit: Visit, chair: number, visits: Visit[], instant = Date.now()) {
  const day = visits.filter((v) => v.day === visit.day)
  const busy = chairBusy(day, chair, instant)
  if (busy) return busy.status === 'seated' ? 'En séance' : 'Appel en cours'
  if (
    day.some(
      (v) =>
        v.chair === chair &&
        v.id !== visit.id &&
        v.status !== 'cancelled' &&
        v.status !== 'missed' &&
        v.minute < visit.minute + visit.length &&
        v.minute + v.length > visit.minute,
    )
  )
    return 'Créneau réservé'
  return ''
}
