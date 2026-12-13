import type { Orbit } from './draw.ts'

const units = [1000, 1000, 1000, 1, 100]
type Selection = Pick<Orbit, 'progress' | 'yaw' | 'pitch' | 'palette' | 'time'>
export function linkFor(view: Selection) {
  const values = [view.progress, view.yaw % (2 * Math.PI), view.pitch, view.palette, view.time % 1000000]
  return '/immersion?vue=' + values.map((v, i) => Math.round(v * units[i])).join('.')
}
export function readSelection(input: string): Selection | undefined {
  const view = new URLSearchParams(input).get('vue')
  if (
    !view ||
    view.length > 45 ||
    !/^[0-9]{1,4}\.-?[0-9]{1,4}\.-?[0-9]{1,4}\.[0-2]\.[0-9]{1,9}$/.test(view)
  )
    return
  const [progress, yaw, pitch, palette, time] = view.split('.').map((v, i) => +v / units[i])
  if (progress > 2 || Math.abs(yaw) > 6.284 || Math.abs(pitch) > 1.51 || time > 1000000) return
  return { progress, yaw, pitch, palette, time }
}
