import { canvasScale, type Mark, type Point } from './annotations.ts'

export const geometryTools = { scale: 'Échelle', distance: 'Distance', angle: 'Angle' } as const
export type Metric = keyof typeof geometryTools
export const isMetric = (k: Mark['kind']): k is Metric => Object.hasOwn(geometryTools, k)
export function segment(a: Point, b: Point, width: number, height: number) {
  return Math.hypot((a[0] - b[0]) * width, (a[1] - b[1]) * height) / canvasScale
}
export function angleAt(a: Point, b: Point, c: Point, width: number, height: number) {
  const ax = (a[0] - b[0]) * width,
    ay = (a[1] - b[1]) * height
  const cx = (c[0] - b[0]) * width,
    cy = (c[1] - b[1]) * height
  if ((!ax && !ay) || (!cx && !cy)) return null
  return (Math.atan2(Math.abs(ax * cy - ay * cx), ax * cx + ay * cy) * 180) / Math.PI
}
export type Reading = {
  index: number
  kind: Metric
  value: number
  unit: 'mm' | 'px' | '°'
  label: string
  title: string
}
const round = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })
export function readings(marks: Mark[], w: number, h: number): Reading[] {
  const ref = marks.find((m) => m.kind === 'scale' && m.points.length === 2)
  const size = ref && segment(ref.points[0], ref.points[1], w, h)
  const factor = ref?.millimeters && size ? ref.millimeters / size : undefined
  const output: Reading[] = []
  const counts = { distance: 0, angle: 0 }
  for (const [index, m] of marks.entries()) {
    if (!isMetric(m.kind) || m.points.length !== (m.kind === 'angle' ? 3 : 2)) continue
    const [a, b, c] = m.points
    const value = m.kind === 'angle' ? angleAt(a, b, c, w, h) : segment(a, b, w, h) * (factor ?? 1)
    if (value === null) continue
    const unit = m.kind === 'angle' ? '°' : factor ? 'mm' : 'px'
    const title = geometryTools[m.kind] + (m.kind === 'scale' ? '' : ' ' + ++counts[m.kind])
    const label =
      (m.kind === 'scale' ? 'Réf. ' : '') + round.format(value) + (unit === '°' ? '' : ' ') + unit
    output.push({ index, kind: m.kind, title, value, unit, label })
  }
  return output
}
