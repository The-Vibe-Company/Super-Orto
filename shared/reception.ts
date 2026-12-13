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
