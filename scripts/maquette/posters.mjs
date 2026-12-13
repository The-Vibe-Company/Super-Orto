// Render the actual WebGL model at double resolution for the low-data and
// no-WebGL modes. Run after build.mjs with the local Vite application available.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
import { preview, spaces } from '../../shared/azur.ts'
import { address } from '../../src/maquette/places.ts'
import { miniatureAddress } from '../../src/maquette/miniature.ts'
const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
  args: ['--enable-unsafe-swiftshader'],
})
const origin = 'http://127.0.0.1:5179'
try {
  const page = await browser.newPage({ deviceScaleFactor: 2 })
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
    const shared = `
      *{animation:none!important;transition:none!important}
      .pv-head,.mn-head{height:0;position:relative}
      .pv-head .brand,.mn-head .brand{position:absolute;top:66px;left:8px;font-size:33px}
      .mn-head .brand{left:74px}
      .pv-head .pv-launch,.pv-head .pv-icon,.pv-links,.pv-toolbar,.pv-assist,.pv-pins,.pv-caption p,
      .mn-choices,.mn-nav,.mn-controls,.mn-take,.pv-switch>*:not(span){display:none}
      .pv-page,.mn-content{padding:0 40px 0 74px;min-height:100svh}
      .pv-shell{display:grid;grid-template-columns:31.5fr 68.5fr;grid-template-areas:'intro visual';grid-template-rows:auto;column-gap:0}
      .pv-page .pv-intro,.mn-caption{align-self:center;padding-top:74px}
      .pv-page .pv-title{font-size:97px}
      .pv-eyebrow,.mn-label,.pv-switch span{font-size:16px;margin:0 0 24px;color:var(--pv-accent)}
      .pv-switch span{font-weight:680;letter-spacing:0.14em;text-transform:uppercase}
      .pv-eyebrow svg,.mn-label svg{width:24px;height:24px}
      .pv-page .pv-view{max-width:100%;width:105%;transform:translateX(10px)}
      .pv-art{margin:0}
      .pavilion:not([data-place='plan']) .pv-shell{grid-template-columns:37fr 63fr}
      .pavilion:not([data-place='plan']) .pv-view{width:100%;transform:none}
      .pavilion.pv-page:not([data-place='plan']) .pv-title {font-size:89px}
      .pavilion.pv-page[data-place='laboratoire'] .pv-title {font-size:76px}
      .mn-content{grid-template-areas:'caption studio';grid-template-rows:auto;grid-template-columns:36% 64%}
      .mn-art{width:100%}
      .mn-size{font-size:20px;margin-top:30px}
      .mn-caption h1{font-size:76px}
    `
    for (const place of ['plan', ...Object.keys(spaces), 'miniature']) {
      const mini = place === 'miniature'
      for (const evening of [false, true]) {
        const view = { place: mini ? 'plan' : place, evening }
        const url = mini ? miniatureAddress(evening) : address(view)
        await page.goto(origin + url)
        await page.waitForSelector((mini ? '.mn-studio' : '.pavilion') + '[data-state="live"]')
        await page.addStyleTag({ content: shared })
        await page.evaluate(async () => {
          const index = document.querySelector('.pv-switch span')
          if (index) index.textContent = 'Visite 3D  ·  ' + index.textContent
          await document.fonts.ready
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        })
        await page.waitForTimeout(300)
        const { image } = preview(view, mini)
        const pixels = await page.screenshot()
        const info = await sharp(pixels)
          .resize(1200, 630)
          .jpeg({ quality: 91, mozjpeg: true })
          .toFile('public' + image)
        console.log(image, info.size)
      }
    }
  }
} finally {
  await browser.close()
}
