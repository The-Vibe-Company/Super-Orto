import { DateTime } from 'luxon'

export const timeZone = 'Europe/Paris'
export const now = () => DateTime.now().setZone(timeZone).setLocale('fr')
export const at = (iso: string) => DateTime.fromISO(iso, { zone: timeZone, locale: 'fr' })
export const today = () => now().toISODate()!
export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
