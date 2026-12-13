import type { createScene } from './scene'
import { download } from '../lib/download'

export type PairScene = ReturnType<typeof createScene>
type Panel = { scene: PairScene; label: string; side: 'A' | 'B' }
export function printPair(panels: [Panel, Panel], divider: number | null, context: string) {
  // The drawing never includes a file name, a dossier number or an identity.
  const canvas = document.createElement('canvas')
  canvas.width = 2000
  canvas.height = 1200
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Cet appareil ne peut pas préparer le PNG.')
  const [a, b] = panels
  const w = 1940,
    h = 888,
    top = 208,
    left = 30
  ctx.fillStyle = '#06132f'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#f9fbff'
  ctx.font = '600 51px "DM Sans Variable", sans-serif'
  ctx.fillText('Super Orto', 54, 85)
  ctx.textAlign = 'right'
  ctx.fillStyle = '#b9eaff'
  ctx.font = '500 38px "DM Sans Variable", sans-serif'
  ctx.fillText('Comparaison 3D', canvas.width - 54, 83)
  const panel = (x: number, width: number, first: boolean) => {
    const fill = ctx.createRadialGradient(
      x + width / 2,
      top + h / 2,
      10,
      x + width / 2,
      top + h / 2,
      Math.max(h, width) * 0.63,
    )
    fill.addColorStop(0, '#ffffff')
    fill.addColorStop(1, first ? '#d9edff' : '#e2ede9')
    ctx.fillStyle = fill
    ctx.fillRect(x, top, width, h)
  }
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(left, top, w, h, 34)
  ctx.clip()
  if (divider === null) {
    const half = (w - 12) / 2
    panel(left, half, a.side === 'A')
    panel(left + half + 12, half, b.side === 'A')
    a.scene.print(ctx, left, top, half, h)
    b.scene.print(ctx, left + half + 12, top, half, h)
  } else {
    panel(left, w, b.side === 'A')
    b.scene.print(ctx, left, top, w, h)
    const cut = Math.round((w * divider) / 100)
    ctx.save()
    ctx.beginPath()
    ctx.rect(left, top, cut, h)
    ctx.clip()
    panel(left, w, a.side === 'A')
    a.scene.print(ctx, left, top, w, h)
    ctx.restore()
    ctx.fillStyle = '#174aa8'
    ctx.fillRect(left + cut - 2, top, 4, h)
  }
  ctx.restore()
  ctx.font = '600 34px "DM Sans Variable", sans-serif'
  ctx.fillStyle = '#eef8ff'
  ctx.fillText(b.label, canvas.width - 54, 168)
  ctx.textAlign = 'left'
  ctx.fillText(a.label, 54, 168)
  ctx.font = '500 28px "DM Sans Variable", sans-serif'
  ctx.fillStyle = '#bed2f4'
  ctx.fillText(context + ' · Illustration sans valeur clinique', 54, 1164, 1880)
  return new Promise<void>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error('La capture n’a pas pu être enregistrée.'))
      download(blob, 'image/png', 'super-orto-comparaison-3d.png')
      resolve()
    }, 'image/png')
  })
}
