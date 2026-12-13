// Render the fallback miniatures from the exact mesh used in the schedule.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import sharp from 'sharp'
const browser = await chromium.launch(
  existsSync('/usr/bin/chromium') ? { executablePath: '/usr/bin/chromium' } : {},
)
try {
  const page = await browser.newPage()
  // Only the local health check is needed to give the renderer a Vite origin.
  await page.goto('http://127.0.0.1:5179/api/health')
  const images = await page.evaluate(async () => {
    const { displaySeats, readSeats } = await import('/src/passages/seats.ts')
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 960
    const render = displaySeats(canvas, await readSeats())
    const both = []
    try {
      for (const [heading, level] of [
        [-0.823, 1],
        [-1.22, 0.19],
      ]) {
        render.draw([{ x: 0, y: 0, size: 960 }], [heading], [level])
        if (canvas.getContext('webgl2').getError()) throw Error('Échec du rendu 3D')
        both.push(canvas.toDataURL('image/png').split(',')[1])
      }
      return both
    } finally {
      render.dispose()
    }
  })
  for (const [i, raw] of images.entries()) {
    const path = 'public/' + (i ? 'fauteuil-repos' : 'fauteuil') + '.webp'
    const result = await sharp(Buffer.from(raw, 'base64'))
      .resize(480)
      .webp({ quality: 93, alphaQuality: 96 })
      .toFile(path)
    console.log(path, result.size)
  }
} finally {
  await browser.close()
}
