import type { Visit } from '../../shared/planning'
import { at, now } from '../../shared/dates'
export function download(data: BlobPart, mime: string, name: string) {
  const url = URL.createObjectURL(new Blob([data], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
export function calendarFile(v: Pick<Visit, 'day' | 'minute' | 'length' | 'id'>) {
  const time = at(v.day).plus({ minutes: v.minute }).toUTC()
  const pattern = "yyyyLLdd'T'HHmmss'Z'"
  // Keep the exported calendar neutral on shared devices.
  const text = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Super Orto//Planning//FR',
    'BEGIN:VEVENT',
    'UID:' + v.id + '@super-orto',
    'DTSTAMP:' + now().toUTC().toFormat(pattern),
    'DTSTART:' + time.toFormat(pattern),
    'DTEND:' + time.plus({ minutes: v.length }).toFormat(pattern),
    'SUMMARY:Rendez-vous au cabinet',
    'CLASS:PRIVATE',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
  download(text, 'text/calendar;charset=utf-8', 'super-orto-' + v.day + '.ics')
}
