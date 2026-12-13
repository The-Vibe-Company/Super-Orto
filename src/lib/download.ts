import type { Visit } from '../../shared/planning'
import { iCalendar } from '../../shared/calendar'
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
  download(iCalendar([v]), 'text/calendar;charset=utf-8', 'super-orto-' + v.day + '.ics')
}
