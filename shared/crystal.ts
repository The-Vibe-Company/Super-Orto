// The public URL never inherits a search term, a session or other query
// parameters. Only the material, percentage and two angles travel.
export const finishes = ['cristal', 'nacre', 'empreinte', 'nebuleuse'] as const
export const materials = ['Cristal', 'Nacre', 'Empreinte', 'Nébuleuse'] as const
export type CrystalPose = { finish: number; opening: number; yaw: number; pitch: number }
export function crystalPose(value: unknown): CrystalPose | null {
  if (typeof value !== 'string' || value.length > 32) return null
  const match = /^([a-z]+)\.(\d{1,3})(?:\.(\d{1,3})\.(-?\d{1,2}))?$/.exec(value)
  if (!match) return null
  const finish = finishes.findIndex((s) => s === match[1]),
    opening = Number(match[2]),
    yaw = Number(match[3] ?? 0),
    pitch = Number(match[4] ?? 0)
  if (finish < 0 || opening > 100 || yaw > 359 || pitch < -84 || pitch > 61) return null
  return { finish, opening, yaw, pitch }
}
export function crystalPath({ finish, opening, yaw, pitch }: CrystalPose) {
  const value = finishes[finish] + '.' + opening + (yaw || pitch ? '.' + yaw + '.' + pitch : '')
  return crystalPose(value) ? '/?sculpture=' + value : '/'
}
