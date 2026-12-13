import type { Visit } from '../../shared/planning'
import { iCalendar } from '../../shared/calendar'
import { download } from './download'

export function calendarFile(v: Pick<Visit, 'day' | 'minute' | 'length' | 'id'>) {
  download(iCalendar([v]), 'text/calendar;charset=utf-8', 'super-orto-' + v.day + '.ics')
}
