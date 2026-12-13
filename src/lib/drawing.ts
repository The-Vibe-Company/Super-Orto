import { drawMetric } from './drawMetric'
import { isMetric, readings } from '../../shared/geometry'
import { canvasScale, pigments, type Mark, type Point } from '../../shared/annotations'

export function project(
  x: number,
  y: number,
  rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): Point {
  const scale = (f: number) => Math.round(Math.max(0, Math.min(1, f)) * canvasScale)
  return [scale((x - rect.left) / rect.width), scale((y - rect.top) / rect.height)]
}

export function paint(target: HTMLCanvasElement, image: HTMLImageElement, marks: Mark[]) {
  const ctx = target.getContext('2d')
  if (!ctx) throw new Error('Dessin indisponible sur cet appareil.')
  const ratio = Math.min(1, 2300 / Math.max(image.naturalWidth, image.naturalHeight))
  const w = Math.max(1, Math.round(image.naturalWidth * ratio))
  const h = Math.max(1, Math.round(image.naturalHeight * ratio))
  if (target.width !== w) target.width = w
  if (target.height !== h) target.height = h
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(image, 0, 0, w, h)
  const unit = Math.max(0.2, Math.min(w, h) / 600)
  const xy = ([x, y]: Point): Point => [(x * w) / canvasScale, (y * h) / canvasScale]
  let index = 0
  const labels = new Map(
    readings(marks, image.naturalWidth, image.naturalHeight).map((item) => [item.index, item]),
  )
  for (const [j, mark] of marks.entries()) {
    ctx.save()
    ctx.strokeStyle = ctx.fillStyle = pigments[mark.color]
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.lineWidth = (mark.width * 1.6 + 1) * unit
    ctx.shadowColor = '#17244599'
    ctx.shadowBlur = unit * 2.7
    ctx.shadowOffsetY = unit
    const [x, y] = xy(mark.points[0])
    const [u, v] = xy(mark.points[mark.points.length - 1])
    ctx.beginPath()
    const reading = labels.get(j)
    if (reading) drawMetric(ctx, mark.points.map(xy), reading, unit)
    else if (mark.kind === 'pin') {
      const radius = unit * (14 + mark.width * 2)
      const cx = Math.max(radius, Math.min(w - radius, x)),
        cy = Math.max(radius, Math.min(h - radius, y))
      ctx.arc(cx, cy, radius, 0, Math.PI * 2)
      ctx.fill()
      ctx.shadowColor = 'transparent'
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = unit * 2
      ctx.stroke()
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = ['Blanc', 'Soleil'].includes(mark.color) ? '#0c1a37' : '#fff'
      ctx.font = 'bold ' + radius * 0.98 + 'px sans-serif'
      ctx.fillText(String(++index), cx, cy + unit)
    } else if (mark.kind === 'ring') {
      ctx.ellipse((x + u) / 2, (y + v) / 2, Math.abs(x - u) / 2, Math.abs(y - v) / 2, 0, 0, Math.PI * 2)
      ctx.stroke()
    } else if (mark.kind === 'arrow') {
      const angle = Math.atan2(v - y, u - x)
      const d = Math.min(Math.hypot(u - x, v - y) * 0.65, (mark.width * 4 + 10) * unit)
      ctx.moveTo(x, y)
      ctx.lineTo(u, v)
      ctx.moveTo(u - Math.cos(angle - 0.53) * d, v - Math.sin(angle - 0.53) * d)
      ctx.lineTo(u, v)
      ctx.lineTo(u - Math.cos(angle + 0.53) * d, v - Math.sin(angle + 0.53) * d)
      ctx.stroke()
    } else {
      ctx.moveTo(x, y)
      for (const point of mark.points.slice(1)) ctx.lineTo(...xy(point))
      ctx.stroke()
    }
    ctx.restore()
  }
}
export async function pictureData(source: HTMLImageElement, marks: Mark[], max = 1800) {
  const staging = document.createElement('canvas')
  paint(staging, source, marks)
  let result = staging
  const factor = max / Math.max(staging.width, staging.height)
  if (factor < 1) {
    result = document.createElement('canvas')
    result.width = Math.max(1, Math.round(staging.width * factor))
    result.height = Math.max(1, Math.round(staging.height * factor))
    const ctx = result.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(staging, 0, 0, result.width, result.height)
  }
  if (marks.some((m) => isMetric(m.kind))) {
    const ctx = result.getContext('2d')!
    const scale = Math.min(result.width, result.height) / 600
    ctx.save()
    ctx.font = '600 ' + 13 * scale + 'px sans-serif'
    const note = 'Démonstration · Mesures indicatives sur aperçu'
    const w = ctx.measureText(note).width + 18 * scale
    ctx.fillStyle = '#061d42da'
    ctx.beginPath()
    ctx.roundRect(7 * scale, result.height - 31 * scale, w, 24 * scale, 5 * scale)
    ctx.fill()
    ctx.fillStyle = 'white'
    ctx.fillText(note, 16 * scale, result.height - 14.5 * scale)
    ctx.restore()
  }
  const bytes = await new Promise<Blob>((resolve, reject) =>
    result.toBlob(
      (v) => (v ? resolve(v) : reject(new Error('Export image indisponible.'))),
      'image/jpeg',
      0.92,
    ),
  )
  return new Uint8Array(await bytes.arrayBuffer())
}
export async function openPicture(url: string) {
  const source = new Image()
  source.src = url
  try {
    await source.decode()
  } catch {
    throw new Error('L’image n’est plus disponible. Rechargez le dossier.')
  }
  return source
}
