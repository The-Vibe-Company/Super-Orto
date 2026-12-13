// The stills are rasterized from the same three point sets as the interactive experience.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage()
  await page.goto('http://127.0.0.1:5179/api/health')
  const views = await page.evaluate(async () => {
    const [{ collection }, { sparkles, still }] = await Promise.all([
      import('/src/immersion/shapes.ts'),
      import('/src/immersion/draw.ts'),
    ])
    const canvas = document.createElement('canvas')
    const scene = sparkles(canvas, collection())
    scene.resize(1400, 1400)
    const images = [0, 1, 2].map((progress) => {
      scene.draw({ ...still, progress }, { x: 700, y: 700, scale: 347 })
      const gl = canvas.getContext('webgl2')
      if (gl.getError() !== gl.NO_ERROR) throw new Error('Rendu incomplet de la constellation')
      return canvas.toDataURL().split(',')[1]
    })
    scene.dispose()
    return images
  })
  await mkdir('public/immersion', { recursive: true })
  for (const [index, name] of ['dent', 'arcade', 'sourire'].entries()) {
    const output = await sharp(Buffer.from(views[index], 'base64'))
      .resize(1120)
      .webp({ quality: 90, effort: 6 })
      .toFile('public/immersion/' + name + '.webp')
    console.log(name, output.size)
  }

  await page.setViewportSize({ width: 1200, height: 630 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('http://127.0.0.1:5179/immersion')
  await page.waitForSelector('.immersion[data-state="live"]')
  await page.addStyleTag({
    content: `
    .immersion{--pad:76px;--bar:205px}
    .imm-space{inset:30px 0 30px 40%}
    .imm-head h1,.imm-foot,.imm-options,.imm-number,.imm-title p{display:none}
    .imm-head .brand{font-size:35px}
    .imm-title{bottom:165px}
    .imm-title:before{content:'Immersion 3D';font-size:21px;text-transform:uppercase;letter-spacing:.18em;color:#9beaff;font-weight:650;}
    .imm-title h2{font-size:0}
    .imm-title h2:before{content:'En lumière.';font-size:114px;letter-spacing:-.04em}
    .imm-title h2 span{display:none}
  `,
  })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(280)
  await page.screenshot({ path: 'public/immersion/partage.jpg', quality: 94, type: 'jpeg' })
} finally {
  await browser.close()
}
