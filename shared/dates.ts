import { DateTime } from 'luxon'

export const timeZone = 'Europe/Paris'
export const now = () => DateTime.now().setZone(timeZone).setLocale('fr')
export const at = (iso: string) => DateTime.fromISO(iso, { zone: timeZone, locale: 'fr' })
export const today = () => now().toISODate()!
export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export function formatDay(iso: string, pattern = 'dd/LL/yyyy') {
  return iso ? at(iso).toFormat(pattern) : 'Non renseigné'
}
export function age(birthDate: string) {
  if (!birthDate) return ''
  const years = Math.floor(now().startOf('day').diff(at(birthDate), 'years').years)
  return years + (years > 1 ? ' ans' : ' an')
}
export function dateLabel(iso: string) {
  const d = at(iso)
  if (d.hasSame(now(), 'day')) return 'Aujourd’hui'
  if (d.hasSame(now().plus({ days: 1 }), 'day')) return 'Demain'
  if (d.hasSame(now().minus({ days: 1 }), 'day')) return 'Hier'
  return capitalize(d.toFormat(d.year === now().year ? 'ccc d LLL' : 'd LLL yyyy'))
}

// A Paris wall-clock time is independent of the number of hours since midnight on a DST change.
export const atMinute = (day: string, minute: number) =>
  at(day).set({ hour: Math.floor(minute / 60), minute: minute % 60 })
