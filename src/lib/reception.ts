import { at } from '../../shared/dates'
export const elapsedSince = (stamp: ReturnType<typeof at>, since: string | null) =>
  since ? Math.max(0, Math.floor(stamp.diff(at(since), 'minutes').minutes)) : 0
export function readRoomSetting(key: string, fallback: string) {
  try {
    return localStorage.getItem('orto.room.' + key) ?? fallback
  } catch {
    return fallback
  }
}
export function saveRoomSetting(key: string, value: string) {
  try {
    localStorage.setItem('orto.room.' + key, value)
  } catch {
    /* Conserver le réglage pour cet écran uniquement. */
  }
}
export const thresholds = [5, 10, 15, 20, 30, 45, 60]
export function delayThreshold() {
  const minutes = Number(readRoomSetting('delay', '15'))
  return thresholds.includes(minutes) ? minutes : 15
}
