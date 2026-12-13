import { iCalendar } from '../../shared/calendar'
import type { Visit } from '../../shared/planning'

// Only the visit's time leaves the desk. Use a stable, opaque calendar UID
// so a second copy of this card identifies the same appointment.
export type VisitCard = { day: string; minute: number; length: number; calendar: string; qr: string }
export async function makeVisitCard(
  v: Pick<Visit, 'id' | 'day' | 'minute' | 'length'>,
): Promise<VisitCard> {
  const { day, minute, length } = v
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode('Super Orto · agenda · ' + v.id),
  )
  const id = Array.from(new Uint8Array(hash, 0, 16), (n) => n.toString(16).padStart(2, '0')).join('')
  const calendar = iCalendar([{ id, day, minute, length }])
  const code = await import('qrcode')
  const qr = await code.toDataURL(calendar, {
    margin: 4,
    scale: 7,
    errorCorrectionLevel: 'M',
    color: { dark: '#071939', light: '#ffffff' },
  })
  return { day, minute, length, calendar, qr }
}
