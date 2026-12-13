import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' })
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error(msg.text().slice(-1100))
  })
  page.on('pageerror', (e) => console.error(e.message))
  await page.route('**/favicon.ico', (route) => route.fulfill({ status: 204 }))
  await page.goto('http://127.0.0.1:5179/api/health')
  const keys = await page.evaluate(async () => {
    const { theatre } = await import('/src/galerie/theatre.ts')
    const { collection } = await import('/src/galerie/collection.ts')
    window.cast = theatre(document.createElement('canvas'))
    return collection.map((t) => t.key)
  })
  await mkdir('public/galerie', { recursive: true })
  for (const [index, key] of keys.entries()) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(key)) continue
    for (const other of [false, true]) {
      const png = await page.evaluate(
        async ({ index, other }) => (await window.cast.poster(index, other, 1344)).split(',')[1],
        { index, other },
      )
      const name = 'public/galerie/' + key + (other ? '-bis' : '') + '.webp'
      const out = await sharp(Buffer.from(png, 'base64'))
        .resize(896)
        .webp({ quality: 85, alphaQuality: 82, effort: 5 })
        .toFile(name)
      console.log(key, other, out.size)
    }
  }
  await page.evaluate(() => window.cast.dispose())
  for (const key of keys) {
    if (
      process.argv.length > 2 &&
      !process.argv.slice(2).includes(key) &&
      !process.argv.includes('mini')
    )
      continue
    for (const suffix of ['', '-bis']) {
      const base = 'public/galerie/' + key + suffix
      await sharp(base + '.webp')
        .resize(268)
        .webp({ quality: 79, alphaQuality: 75, effort: 5 })
        .toFile(base + '-mini.webp')
    }
  }
  if (process.argv.length === 2 || process.argv.includes('share')) {
    const stack = await Promise.all(
      ['particules', 'couleurs', 'cabinet'].map(async (key, i) => {
        const size = i === 2 ? 114 : 96
        return {
          input: await sharp('public/galerie/' + key + '.webp')
            .resize(size)
            .png()
            .toBuffer(),
          left: [0, 120, 51][i],
          top: (114 - size) / 2,
        }
      }),
    )
    await sharp({ create: { width: 216, height: 114, channels: 4, background: '#00000000' } })
      .composite(stack)
      .webp({ quality: 90 })
      .toFile('public/galerie/apercu.webp')
    await page.setViewportSize({ width: 1200, height: 630 })
    await page.goto('http://127.0.0.1:5179/galerie')
    await page.waitForSelector('.galerie[data-state=live] .gal-window[data-live$=particules]')
    await page.evaluate(async () => {
      await document.fonts.ready
      document.querySelector('.gal-description h1').innerHTML = 'La galerie <em>3D.</em>'
    })
    await page.addStyleTag({
      content: `
      .gal-head :is(nav,div),.gal-circle,.gal-index,.gal-actions,.gal-description p {display:none!important}
      .galerie {grid-template-columns:1fr;grid-template-rows:4px 1fr 146px}
      .gal-head{display:block;position:absolute;top:44px;left:54px;padding:0}
      .gal-head .brand{font-size:30px}
      .gal-story{padding:0 20px 34px}
      .gal-description h1{margin-top:0;font-size:94px;}
      .gal-window{grid-row:2}
      .gal-story{grid-row:3;grid-column:1}
      .gal-description h1 em{display:inline}
      .gal-window canvas,.gal-window .gal-night{mask-image:none}
    `,
    })
    await page.waitForFunction(() => document.querySelector('.gal-window canvas').width > 1200)
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    )
    await page.screenshot({ path: 'public/galerie/partage.jpg', type: 'jpeg', quality: 94 })
  }
} finally {
  await browser.close()
}
