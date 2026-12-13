import { height, sheet, width, type Printed } from './press'
import { download } from '../lib/download'

function raster(canvas: HTMLCanvasElement, type: string): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (data) => (data ? resolve(data) : reject(new Error('Export indisponible'))),
      type,
      0.973,
    ),
  )
}
export type Layout = 'image' | 'fold' | 'duplex'
const mm = 72 / 25.4

async function board(print: Printed, duplex: boolean) {
  const { PDFDocument, rgb, PageSizes } = await import('pdf-lib')
  const pdf = await PDFDocument.create()
  pdf.setTitle('Super Orto · ' + print.info.name + (duplex ? ' · Recto verso' : ' · Cartes à plier'))
  pdf.setAuthor('Super Orto')
  const [front, back] = await Promise.all(
    [print.proof, print.back].map(async (source) =>
      pdf.embedJpg(await (await raster(source, 'image/jpeg')).arrayBuffer()),
    ),
  )
  // Touching 85 × 55 mm rectangles. Centre both axes on the paper. All cut marks
  // are outside the artwork, so the two sides can also be folded by hand.
  for (let n = 0; n < (duplex ? 2 : 1); n++) {
    const page = pdf.addPage(PageSizes.A4)
    const { width: w, height: h } = page.getSize()
    const left = w / 2 - 85 * mm,
      base = h / 2 - 137.5 * mm
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 5; i++) {
        page.drawImage(duplex ? (n ? back : front) : j ? front : back, {
          x: left + j * 85 * mm,
          y: base + i * 55 * mm,
          width: 85 * mm,
          height: 55 * mm,
        })
      }
    }
    function line(x: number, y: number, dx: number, dy: number, fold = false) {
      page.drawLine({
        start: { x, y },
        end: { x: x + dx, y: y + dy },
        thickness: fold ? 0.74 : 0.4,
        color: fold ? rgb(0.13, 0.25, 0.78) : rgb(0.32, 0.33, 0.41),
        dashArray: fold ? [2.1, 1.8] : undefined,
      })
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i <= 5; i++) line(w / 2 + s * 86 * mm, base + i * 55 * mm, s * 5 * mm, 0)
      for (let i = 0; i <= 2; i++)
        line(left + i * 85 * mm, h / 2 + s * 138.5 * mm, 0, s * 3 * mm, !duplex && i === 1)
    }
  }
  return new Blob([new Uint8Array(await pdf.save())], { type: 'application/pdf' })
}

async function pair(print: Printed) {
  // Keep the 508 ppi originals in the print PDFs. At 1,419 px wide the
  // shareable PNG still gives the code almost 500 pixels on each side.
  const context = sheet((width + 192) * 0.75, (height * 2 + 256) * 0.75)
  context.scale(0.75, 0.75)
  context.imageSmoothingQuality = 'high'
  const bg = context.createLinearGradient(0, 0, width + 192, height * 2 + 256)
  const p = print.info.paper
  bg.addColorStop(0, '#060c24')
  bg.addColorStop(0.34, p.room)
  bg.addColorStop(1, '#080e28')
  context.fillStyle = bg
  context.fillRect(0, 0, width + 192, height * 2 + 256)
  context.fillStyle = '#06102cb4'
  context.fillRect(0, 0, width + 192, height * 2 + 256)
  for (const [i, source] of [print.proof, print.back].entries()) {
    const x = 96,
      y = 96 + i * (height + 64)
    context.beginPath()
    context.roundRect(x, y, width, height, 80)
    context.save()
    context.shadowColor = '#0307188a'
    context.shadowOffsetY = 25
    context.shadowBlur = 42
    context.fill()
    context.restore()
    context.save()
    context.clip()
    context.drawImage(source, x, y)
    context.restore()
    context.strokeStyle = '#ffffff87'
    context.lineWidth = 3.5
    context.stroke()
  }
  return raster(context.canvas, 'image/png')
}
export async function save(print: Printed, layout: Layout) {
  const file = layout === 'image' ? await pair(print) : await board(print, layout === 'duplex')
  const title =
    'Super-Orto-' + (print.info.practice ? 'premiere-visite-' : 'carte-') + print.info.edition
  const suffix = { image: '.png', duplex: '-recto-verso.pdf', fold: '-a-plier.pdf' }
  download(file, file.type, title + suffix[layout])
}
