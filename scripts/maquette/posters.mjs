// Render the actual WebGL model at double resolution for the low-data and
// no-WebGL modes. Run after build.mjs with the local Vite application available.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
  args: ['--enable-unsafe-swiftshader'],
})
const origin = 'http://127.0.0.1:5179'
try {
  const page = await browser.newPage()
  if (process.argv[2] !== 'share') {
    await mkdir('public/pavillon', { recursive: true })
    await page.goto(origin + '/api/health')
    const places = await page.evaluate(async () => {
      const [{ unpack }, { pavilion }, { rooms, poster, frame }] = await Promise.all([
        import('/src/maquette/unpack.ts'),
        import('/src/maquette/draw.ts'),
        import('/src/maquette/places.ts'),
      ])
      const canvas = document.createElement('canvas')
      canvas.width = 2450
      canvas.height = Math.round(canvas.width * 0.742)
      const scene = pavilion(
        canvas,
        unpack(new Uint8Array(await (await fetch('/src/maquette/azur.pack')).arrayBuffer())),
      )
      window.poster = (choice) => {
        scene.draw(frame(choice))
        const gl = canvas.getContext('webgl2')
        if (gl.getError() !== gl.NO_ERROR) throw new Error('Dessin incomplet de la maquette')
        return [poster(choice), canvas.toDataURL().split(',')[1]]
      }
      return ['plan', ...rooms.map((r) => r.slug)]
    })
    for (const place of places)
      for (const evening of [false, true]) {
        const [url, image] = await page.evaluate((choice) => window.poster(choice), { place, evening })
        const output = await sharp(Buffer.from(image, 'base64'))
          .resize(1280)
          .webp({ quality: 86, effort: 6 })
          .toFile('public' + url)
        console.log(url, output.size)
      }
  }
  if (process.argv[2] !== 'stills') {
    await page.setViewportSize({ width: 1200, height: 630 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(origin + '/cabinet-3d?heure=soir')
    await page.waitForSelector('.pavilion[data-state="live"]')
    await page.addStyleTag({
      content: `
    .pv-head{height:0;position:relative}
    .pv-head .brand{position:absolute;top:66px;left:8px;font-size:33px}
    .pv-head .pv-launch,.pv-head .pv-icon,.pv-links,.pv-toolbar,.pv-assist,.pv-pins,.pv-caption p{display:none}
    .pv-page{padding:0 40px 0 74px}
    .pv-shell{display:grid;grid-template-columns:31.5fr 68.5fr;grid-template-areas:'intro visual';grid-template-rows:auto;column-gap:0}
    .pv-intro{align-self:center;padding-top:74px}
    .pv-page .pv-title{font-size:97px}
    .pv-eyebrow{font-size:15px;margin-bottom:24px}
    .pv-eyebrow svg{width:24px;height:24px}
    .pv-page .pv-view{max-width:100%;width:105%;transform:translateX(10px)}
    .pv-art{margin:0}
   `,
    })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(460)
    await page.screenshot({ path: 'public/pavillon/partage.jpg', quality: 94, type: 'jpeg' })
  }
} finally {
  await browser.close()
}
