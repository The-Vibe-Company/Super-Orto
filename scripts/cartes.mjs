// The link preview is the front cover. It never contains a QR code or a
// practice-specific print. Start the development server before rendering.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
import { finishes } from '../shared/crystal.ts'
import { invitationPath } from '../shared/invitation.ts'

const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  await mkdir('public/cartes', { recursive: true })
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    reducedMotion: 'reduce',
    deviceScaleFactor: 2,
  })
  for (const edition of finishes) {
    await page.goto('http://127.0.0.1:5179' + invitationPath(edition, false))
    const artwork = await page.evaluate(async (edition) => {
      const { cover } = await import('/src/cartes/press.ts')
      const { printInfo } = await import('/src/cartes/editions.ts')
      const canvas = await cover(printInfo(edition, { kind: 'demo' }, location.origin))
      return canvas.toDataURL().split(',')[1]
    }, edition)
    const { size } = await sharp(Buffer.from(artwork, 'base64'))
      .extract({ left: 24, top: 24, width: 1652, height: 1052 })
      .resize(964)
      .webp({ quality: 90, effort: 6 })
      .toFile('public/cartes/' + edition + '.webp')
    console.log(edition + ' · Visuel de réservation', size)
    if (process.argv[2] === 'couvertures') continue
    await page.waitForSelector('.oc-studio[data-state="live"]')
    await page.addStyleTag({
      content: `
    .oc-head,.oc-prev-next,.oc-bottom{display:none!important}
    .oc-studio{grid-template-rows:1fr}
    .oc-centre{padding-bottom:54px}
    .oc-turn{width:708px}
   `,
    })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(380)
    const image = await sharp(await page.screenshot())
      .resize(1200, 630)
      .jpeg({ quality: 91, mozjpeg: true })
      .toFile('public/cartes/' + edition + '.jpg')
    console.log(edition, image.size)
  }
} finally {
  await browser.close()
}
