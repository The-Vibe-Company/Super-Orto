import type { PrintInfo } from './editions'
type Ctx = CanvasRenderingContext2D
const tau = Math.PI * 2
export function border(ctx: Ctx, { paper: p }: PrintInfo) {
  const rim = ctx.createLinearGradient(0, 0, 1625, 1050)
  ;['#ffffffaa', p.glow + '44', '#ffffff11', '#ffffffe0', p.glow + '22', '#ffffff66'].forEach(
    (colour, i) => rim.addColorStop(i / 5, colour),
  )
  ctx.lineWidth = 2.2
  ctx.strokeStyle = rim
  ctx.beginPath()
  ctx.roundRect(16, 16, 1668, 1068, 64)
  ctx.stroke()
}
function glint(ctx: Ctx, x: number, y: number, n: number) {
  ctx.beginPath()
  ctx.moveTo(x, y - n)
  for (let i = 0; i < 4; i++) {
    const a = (i * tau) / 4
    ctx.quadraticCurveTo(x, y, x + n * Math.cos(a), y + n * Math.sin(a))
  }
  ctx.fill()
}
export function ornaments(ctx: Ctx, info: PrintInfo, back: boolean, die: boolean) {
  const p = info.paper
  ctx.save()
  const light = info.index === 1
  const gold = ctx.createLinearGradient(770, 910, 1530, 180)
  ;[p.glow, '#ffffff', p.foil[0], p.foil[2], '#ffffff'].forEach((v, i) => gold.addColorStop(i / 4, v))
  ctx.fillStyle = ctx.strokeStyle = die ? 'white' : gold
  let seed = 3391
  const uniform = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  for (let i = 0; i < 860; i++) {
    const x = uniform() * 1650 + 25
    const y = uniform() * 1060 + 20
    ctx.globalAlpha = 0.07 + 0.46 * uniform()
    if (x < 828) ctx.globalAlpha *= 0.25
    if (back) ctx.globalAlpha *= 0.55
    const r = uniform() ** 3 * 1.95 + 0.45
    ctx.beginPath()
    ctx.arc(x, y, r, 0, tau)
    ctx.fill()
  }
  // Guilloché, printed in fine variable-pitch arcs just outside the lens.
  ctx.translate(back ? 1498 : 1296, back ? 509 : 535)
  ctx.rotate(-0.53)
  for (let i = 0; i < 48; i++) {
    const k = i / 47
    ctx.globalAlpha = (die ? 0.31 : light ? 0.48 : 0.29) * (1 - k ** 1.3) * (back ? 0.54 : 1)
    ctx.lineWidth = 1.28
    ctx.beginPath()
    ctx.ellipse(k * 116, 55 * k, 611 + 462 * k ** 1.36, 220 + 471 * k, 0.28 * k, 0, tau)
    ctx.stroke()
  }
  ctx.globalAlpha = 0.95
  ctx.lineWidth = 2.25
  ctx.beginPath()
  ctx.ellipse(0, 0, 604, 208, 0, 0, tau)
  ctx.stroke()
  ctx.globalAlpha = 0.49
  ctx.setLineDash([2.4, 8.5])
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.ellipse(0, 0, 565, 483, 0, 0, tau)
  ctx.stroke()
  ctx.setLineDash([])
  for (const a of [-0.77, 2.18, 1.19, 4.35, -2.21]) {
    const x = 565 * Math.cos(a),
      y = 483 * Math.sin(a)
    ctx.globalAlpha = 0.95
    glint(ctx, x, y, a === 4 ? 30 : 14)
  }
  ctx.restore()
}
