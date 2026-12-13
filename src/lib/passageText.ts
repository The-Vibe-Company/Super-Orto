import { doctorTimes, timedParts, splitTime, type Timing, type Timed } from '../../shared/passages.ts'
import { timeText } from '../../shared/planning.ts'
export function passageText(value: Timing, minute?: number) {
  return minute !== undefined && Number.isFinite(minute)
    ? doctorTimes({ ...value, minute })
        .map(({ start, end }) => timeText(start) + ' – ' + timeText(end))
        .join('  ·  ')
    : timedParts(value)
        .map(({ start, end }) => start + ' à ' + end + ' min')
        .join('  ·  ')
}
export function csvPassages(slot: Timed) {
  return splitTime(slot)
    ? doctorTimes(slot)
        .map(({ start, end }) => timeText(start) + '-' + timeText(end))
        .join(' / ')
    : ''
}
