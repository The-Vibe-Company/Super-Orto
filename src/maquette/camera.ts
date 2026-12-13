export type Point = [number, number, number]
export type View = {
  focus: Point
  yaw: number
  altitude: number
  span: number
  light: number
  back: number
}
export const overview: View = {
  focus: [0, 1.04, 0],
  yaw: 0.49,
  altitude: 0.653,
  span: 15.5,
  light: 0,
  back: 0,
}
export function camera(view: View, w: number, h: number) {
  const a = view.yaw,
    b = view.altitude,
    sa = Math.sin(a),
    ca = Math.cos(a),
    sb = Math.sin(b),
    cb = Math.cos(b)
  const right: Point = [ca, 0, -sa],
    up: Point = [-sa * sb, cb, -ca * sb],
    look: Point = [sa * cb, sb, ca * cb]
  const size = Math.min(w / view.span, h / (view.span * 0.742))
  const project = (point: Point) => {
    const dot = (axis: Point) => point.reduce((d, x, i) => d + (x - view.focus[i]) * axis[i], 0)
    return { x: w * 0.5 + dot(right) * size, y: h * 0.5 - dot(up) * size }
  }
  return { look, right, up, size, project }
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(v, b))
export const degrees = (rad: number) => Math.round((rad * 180) / Math.PI)
export function orbit(view: View, dx: number, dy: number, wide: boolean): View {
  const yaw = clamp(view.yaw + dx, 0.015, 1.548)
  const altitude = clamp(view.altitude + dy, wide ? 0.494 : 0.284, wide ? 1.341 : 1.252)
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  // Fit the turned edges, the cornice and the plinth to the height of the canvas.
  const height = (11.91 * s + 9.02 * c) * Math.sin(altitude) + 4.224 * Math.cos(altitude)
  const span = wide ? Math.max(overview.span, (height + 0.219) / 0.742) : view.span
  return { ...view, yaw, altitude, span }
}

export function approach(from: View, to: View, t: number): View {
  if (t >= 1) return to
  if (t <= 0) return from
  const progress = t * t * t * (t * (t * 6 - 15) + 10)
  const mix = (a: number, b: number) => a + (b - a) * progress
  const focus = from.focus.map((x, i) => mix(x, to.focus[i])) as Point
  const distance = Math.hypot(to.focus[0] - from.focus[0], to.focus[2] - from.focus[2])
  const lift = distance * Math.sin(progress * Math.PI)
  return {
    focus,
    yaw: mix(from.yaw, to.yaw),
    altitude: mix(from.altitude, to.altitude) + lift * 0.038,
    span: mix(from.span, to.span) + lift * 0.63,
    light: mix(from.light, to.light),
    back: mix(from.back, to.back),
  }
}
