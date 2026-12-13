import type { Point } from '../../shared/annotations'
import type { Reading } from '../../shared/geometry'

export function drawMetric(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  reading: Reading,
  unit: number,
) {
  const [a, b, c] = points
  const { width: w, height: h } = ctx.canvas
  ctx.beginPath()
  if (reading.kind === 'scale') ctx.setLineDash([7 * unit, 5 * unit])
  ctx.moveTo(...a)
  ctx.lineTo(...b)
  if (c) ctx.lineTo(...c)
  ctx.stroke()
  ctx.setLineDash([])
  if (c) {
    const start = Math.atan2(a[1] - b[1], a[0] - b[0])
    const finish = Math.atan2(c[1] - b[1], c[0] - b[0])
    const r = Math.min(
      35 * unit,
      Math.hypot(a[1] - b[1], a[0] - b[0]) * 0.42,
      Math.hypot(c[1] - b[1], c[0] - b[0]) * 0.42,
    )
    ctx.beginPath()
    ctx.arc(...b, r, start, finish, Math.sin(finish - start) < 0)
    ctx.stroke()
  }
  ctx.shadowColor = 'transparent'
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 1.6 * unit
  for (const p of points) {
    ctx.beginPath()
    ctx.arc(...p, 5.6 * unit, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  const cx = c ? b[0] : (a[0] + b[0]) / 2
  const cy = c ? b[1] : (a[1] + b[1]) / 2
  ctx.font = '600 ' + 16 * unit + 'px sans-serif'
  const bw = Math.min(w, ctx.measureText(reading.label).width + 18 * unit)
  const bh = Math.min(h, 27 * unit)
  const x = Math.max(0, Math.min(w - bw, cx - bw / 2))
  const y = Math.max(0, Math.min(h - bh, cy > bh + 11 * unit ? cy - bh - 11 * unit : cy + 11 * unit))
  ctx.fillStyle = '#061d42e8'
  ctx.beginPath()
  ctx.roundRect(x, y, bw, bh, 7 * unit)
  ctx.fill()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = 'white'
  ctx.fillText(reading.label, x + bw / 2, y + bh / 2 + unit * 0.55, bw)
}
