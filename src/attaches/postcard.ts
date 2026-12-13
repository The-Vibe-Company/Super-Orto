import type { Viewer } from './Studio'
import { pigments, positions, type Style } from './palette'
import { download } from '../lib/download'

// Draw only the fictional cast. Never take a screenshot of the session,
// consultation or active chart behind the atelier.
export async function postcard(
  viewer: Viewer,
  style: Style,
  title: string,
  qr: string,
  active: () => boolean,
) {
  const canvas = document.createElement('canvas')
  canvas.width = 1440
  canvas.height = 1920
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Dessin indisponible.')
  const code = new Image()
  code.src = qr
  await Promise.all([
    code.decode(),
    document.fonts.load('italic 400 173px "Instrument Serif"'),
    document.fonts.load('600 40px "DM Sans Variable"'),
  ])
  if (!active()) return
  const face = '"DM Sans Variable",sans-serif',
    ink = '#0d2046',
    blue = '#144edc',
    subtle = '#435878'
  const fill = ctx.createLinearGradient(0, 0, 1420, 1920)
  fill.addColorStop(0, '#fffffe')
  fill.addColorStop(0.33, '#daeeff')
  fill.addColorStop(0.63, '#dadbff')
  fill.addColorStop(0.98, '#f5f8ff')
  ctx.fillStyle = fill
  ctx.fillRect(0, 0, 1440, 1920)
  function label(msg: string, x: number, y: number, size: number, weight = 550, color = ink) {
    ctx!.fillStyle = color
    ctx!.font = weight + ' ' + size + 'px ' + face
    ctx!.letterSpacing = -0.031 * size + 'px'
    ctx!.fillText(msg, x, y)
  }
  ctx.strokeStyle = blue
  ctx.lineWidth = 9.6
  ctx.lineCap = 'round'
  for (const radius of [16, 32]) {
    ctx.beginPath()
    ctx.arc(118, 93, radius, 0, Math.PI)
    ctx.stroke()
  }
  label('Super Orto', 167, 125, 51, 770)
  ctx.textAlign = 'right'
  label('L’atelier 3D', 1353, 122, 37, 630, blue)
  ctx.textAlign = 'left'
  ctx.font = 'italic 400 182px "Instrument Serif",serif'
  ctx.letterSpacing = '-7px'
  ctx.fillStyle = ink
  ctx.fillText(title + '.', 83, 323)
  label('Attaches en ' + (style.finish === 'metal' ? 'métal' : 'céramique'), 92, 397, 45, 550, subtle)
  ctx.save()
  ctx.translate(721, 937)
  ctx.scale(1, 0.17)
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 540)
  glow.addColorStop(0, '#2c327e62')
  glow.addColorStop(0.54, '#5a61a837')
  glow.addColorStop(1, '#667cdf00')
  ctx.fillStyle = glow
  ctx.fillRect(-540, -540, 1080, 1080)
  ctx.restore()
  viewer.capture(ctx, 47, 418, 1346, 620)
  ctx.fillStyle = '#ffffffdf'
  ctx.beginPath()
  ctx.roundRect(64, 1062, 1312, 500, 54)
  ctx.fill()
  label('Mes élastiques', 124, 1156, 53, 690)
  positions.forEach((v, i) => {
    const x = 126 + (i % 4) * 312,
      y = 1247 + Math.floor(i / 4) * 112
    const [name, colour] = pigments[style.bands[i]]
    ctx.beginPath()
    ctx.arc(x + 23, y, 23, 0, Math.PI * 2)
    ctx.lineWidth = 21
    ctx.strokeStyle = colour
    ctx.shadowColor = '#18235040'
    ctx.shadowOffsetY = 3
    ctx.shadowBlur = 6
    ctx.stroke()
    ctx.shadowColor = 'transparent'
    label('Dent ' + v, x + 74, y - 6, 26, 510, subtle)
    label(name, x + 74, y + 33, 36, 660)
  })
  ctx.fillStyle = 'white'
  ctx.beginPath()
  ctx.roundRect(64, 1610, 249, 249, 27)
  ctx.fill()
  ctx.drawImage(code, 71, 1617, 235, 235)
  label('Ouvrir en 3D', 368, 1697, 51, 720, ink)
  label('Scannez pour retrouver ces couleurs.', 368, 1762, 41, 510, subtle)
  label('Illustration fictive · Teintes indicatives', 369, 1834, 32, 510, subtle)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  canvas.width = canvas.height = 1
  if (!blob) throw new Error('Image non disponible.')
  if (active()) download(blob, 'image/png', 'super-orto-palette.png')
}
