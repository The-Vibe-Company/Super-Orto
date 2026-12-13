import { toCanvas } from 'qrcode'
import type { Paper, PrintInfo } from './editions'
import { border, ornaments } from './tracery'

type Ctx = CanvasRenderingContext2D
type Colour = string | CanvasGradient
export const width = 1700,
  height = 1100
export const lens = { x: 1242, y: 535, size: 957 }
export const codeFrame = { x: 954, y: 218, edge: 664 }
const sans = '"DM Sans Variable",sans-serif',
  display = '"Manrope Variable", sans-serif'
const face = (n: number, weight = 540) => weight + ' ' + n + 'px ' + sans
const italic = (n: number) => 'italic 400 ' + n + 'px "Instrument Serif",serif'
export function sheet(w = width, h = height) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Dessin de la carte indisponible sur cet appareil.')
  return ctx
}

function ink(
  ctx: Ctx,
  text: string,
  x: number,
  baseline: number,
  font: string,
  tracking: number,
  colour: Colour,
  max?: number,
) {
  ctx.font = font
  ctx.letterSpacing = tracking + 'px'
  ctx.fillStyle = colour
  if (max) ctx.fillText(text, x, baseline, max)
  else ctx.fillText(text, x, baseline)
}

function wrap(ctx: Ctx, line: string, limit: number) {
  const words = line.split(' ')
  const lines: string[] = []
  let last = ''
  for (const word of words) {
    const candidate = last ? last + ' ' + word : word
    if (ctx.measureText(candidate).width <= limit) {
      last = candidate
      continue
    }
    if (last) lines.push(last)
    last = ''
    for (const letter of word) {
      if (ctx.measureText(last + letter).width > limit) {
        lines.push(last)
        last = ''
      }
      last += letter
    }
  }
  if (last) lines.push(last)
  return lines
}

function practiceName(
  ctx: Ctx,
  name: string,
  x: number,
  mid: number,
  max: number,
  space: number,
  colour: Colour,
) {
  // Preserve the full published name, including a long word with no spaces.
  let n = 128
  for (; ; n -= 2) {
    ctx.font = face(n, 590)
    ctx.letterSpacing = -n * 0.052 + 'px'
    const lines = wrap(ctx, name, max)
    if (lines.length * n * 1.04 <= space || n <= 36) {
      for (let i = 0; i < lines.length; i++)
        ink(
          ctx,
          lines[i],
          x,
          mid + n * 0.34 + (i - (lines.length - 1) / 2) * n * 1.04,
          ctx.font,
          -n * 0.052,
          colour,
          max,
        )
      return
    }
  }
}

function brand(ctx: Ctx, x: number, y: number, scale: number, colour: Colour, wordmark = true) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.strokeStyle = colour
  ctx.lineWidth = 5.6
  ctx.lineCap = 'round'
  for (const r of [18.5, 9.5]) {
    ctx.beginPath()
    ctx.arc(22, r === 18.5 ? 13.5 : 10.5, r, 0, Math.PI)
    ctx.stroke()
  }
  if (wordmark) ink(ctx, 'Super Orto', 54, 31, '780 34px ' + display, -2.16, colour)
  ctx.restore()
}

function foil(ctx: Ctx, p: Paper) {
  const gradient = ctx.createLinearGradient(98, 593, 784, 730)
  p.foil.forEach((v, i) => gradient.addColorStop(i * 0.5, v))
  return gradient
}
function field(ctx: Ctx, info: PrintInfo, back: boolean) {
  const p = info.paper
  const base = ctx.createLinearGradient(16, 54, 1700, 884)
  for (const [i, colour] of [p.paper, p.shadow, p.base].entries()) base.addColorStop(i * 0.5, colour)
  ctx.fillStyle = base
  ctx.fillRect(0, 0, width, height)
  const glow = (x: number, y: number, r: number, colour: string, alpha: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, colour)
    g.addColorStop(1, colour + '00')
    ctx.globalAlpha = alpha
    ctx.fillStyle = g
    ctx.fillRect(0, 0, width, height)
    ctx.globalAlpha = 1
  }
  glow(1590, -40, 900, p.edge, 0.68)
  glow(152, 1210, 743, p.edge, 0.34)
  glow(1275, 550, 840, p.edge, 0.61)
  glow(1360, 468, 562, p.glow, 0.44)
  glow(1022, 946, 458, info.index === 3 ? '#1e70ff' : p.glow, 0.45)
  if (info.index === 1) glow(570, 245, 960, '#ffffff', 0.9)
  if (back) glow(1616, 830, 800, p.edge, 0.42)
  ornaments(ctx, info, back, false)
  border(ctx, info)
}

function headline(ctx: Ctx, info: PrintInfo, die = false) {
  const { paper: p, issue, name, practice } = info
  const white = die ? '#ffffff' : p.ink
  const metal = die ? '#ffffff' : foil(ctx, p)
  const soft = die ? '#c2c2c2' : p.inkSoft
  if (practice) {
    brand(ctx, 100, 83, 2.1, metal, false)
    ink(ctx, 'ORTHODONTIE', 224, 140, face(32, 690), 6.2, soft)
    practiceName(ctx, practice, 98, 527, 714, 410, white)
  } else {
    brand(ctx, 100, 83, 2.1, white)
    ink(ctx, 'Votre cabinet,', 96, 523, face(116, 560), -7.9, white, 712)
    ink(ctx, 'bien aligné.', 97, 699, italic(177), -6.2, metal, 733)
  }
  const y = 971
  ink(
    ctx,
    practice ? 'PREMIÈRE VISITE  ·  DÉMO' : 'LOGICIEL D’ORTHODONTIE',
    105,
    y,
    face(32, 680),
    5.45,
    soft,
  )
  ctx.strokeStyle = metal
  ctx.lineWidth = 2.3
  ctx.beginPath()
  ctx.moveTo(106, 899)
  ctx.lineTo(231, 899)
  ctx.stroke()
  ctx.textAlign = 'right'
  ink(ctx, name.toUpperCase() + '    /    ' + issue, 1596, y, face(26, 630), 4.4, soft)
  ctx.textAlign = 'left'
}

function reverse(ctx: Ctx, info: PrintInfo, qr: HTMLCanvasElement) {
  const { paper: p, practice, expiry } = info
  field(ctx, info, true)
  brand(ctx, 100, 83, 1.96, p.ink)
  if (practice) {
    ink(ctx, 'Première visite', 99, 359, italic(116), -4.9, foil(ctx, p), 776)
    practiceName(ctx, practice, 101, 492, 766, 198, p.ink)
    ink(ctx, 'Scannez pour demander', 102, 706, face(49), -1.6, p.ink)
    ink(ctx, 'un rendez-vous au cabinet.', 102, 765, face(49), -1.6, p.ink)
    ink(ctx, 'Démonstration · Données fictives', 102, 937, face(37, 680), -0.5, p.inkSoft)
    if (expiry) ink(ctx, expiry, 102, 993, face(34, 540), -0.6, p.inkSoft, 756)
  } else {
    ink(ctx, 'À vous', 99, 462, face(135), -9, p.ink)
    ink(ctx, 'de jouer.', 95, 634, italic(182), -6, foil(ctx, p))
    ink(ctx, 'Scannez pour essayer le logiciel', 103, 769, face(49), -1.55, p.ink, 768)
    ink(ctx, 'avec un cabinet fictif.', 103, 830, face(49), -1.55, p.ink)
    ink(ctx, 'DÉMO SANS COMPTE', 105, 972, face(30, 670), 5.75, p.inkSoft)
  }
  const { x, y, edge } = codeFrame
  ctx.fillStyle = 'white'
  ctx.beginPath()
  ctx.roundRect(x, y, edge, edge, 52)
  ctx.fill()
  // Draw with an integer pixel pitch, preserving four white modules on each side.
  ctx.drawImage(qr, x + Math.floor((edge - qr.width) / 2), y + Math.floor((edge - qr.height) / 2))
}

export type Printed = Awaited<ReturnType<typeof engrave>>
export async function engrave(info: PrintInfo) {
  const qr = document.createElement('canvas')
  await Promise.all([
    document.fonts.load('780 72px ' + display, 'Super Orto'),
    document.fonts.load(face(64), 'Cabinet ' + (info.practice ?? '')),
    document.fonts.load(italic(144), 'À vous de jouer. bien aligné.'),
    toCanvas(qr, info.link, { scale: 1, margin: 4, errorCorrectionLevel: 'M' }),
  ])
  await toCanvas(qr, info.link, {
    scale: Math.max(1, Math.floor((codeFrame.edge - 18) / qr.width)),
    margin: 4,
    errorCorrectionLevel: 'M',
    color: { dark: '#081635', light: '#ffffff' },
  })
  const front = sheet(),
    back = sheet(),
    relief = sheet()
  field(front, info, false)
  headline(front, info)
  relief.fillStyle = '#000'
  relief.fillRect(0, 0, width, height)
  ornaments(relief, info, false, true)
  headline(relief, info, true)
  reverse(back, info, qr)
  // A static export must work without WebGL, including after a graphics reset.
  const proof = sheet()
  proof.drawImage(front.canvas, 0, 0)
  await addJewel(proof, info)
  return { info, front: front.canvas, back: back.canvas, relief: relief.canvas, proof: proof.canvas }
}
async function addJewel(proof: Ctx, info: PrintInfo) {
  const image = new Image()
  image.src = '/' + info.edition + '.webp'
  await image.decode()
  proof.drawImage(image, lens.x - lens.size * 0.5, lens.y - lens.size * 0.5, lens.size, lens.size)
}

// Generated at design time. The booking page gets a small cover and renders
// the practice's public label as live text, with no QR library or 3D worker.
export async function cover(info: PrintInfo) {
  const proof = sheet()
  field(proof, info, false)
  await addJewel(proof, info)
  return proof.canvas
}
