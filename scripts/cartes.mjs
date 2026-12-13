// The link preview is the front cover. It never contains a QR code or a
// practice-specific print. Start the development server before rendering.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
import { finishes } from '../shared/crystal.ts'
import { invitationPath } from '../shared/invitation.ts'
import { publicSite } from './kit.mjs'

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
  const supports = process.argv[2] === 'supports'
  for (const edition of supports ? ['nebuleuse'] : finishes) {
    await page.goto('http://127.0.0.1:5179' + invitationPath(edition, false))
    if (supports) {
      // Use the exact same print pipeline as a visitor. Never print a booking URL.
      await mkdir('scripts/supports', { recursive: true })
      for (const format of ['image', 'fold', 'duplex']) {
        const [file] = await Promise.all([
          page.waitForEvent('download'),
          page.evaluate(
            async ({ edition, publicSite, format }) => {
              const { engrave } = await import('/src/cartes/press.ts')
              const { printInfo } = await import('/src/cartes/editions.ts')
              const { save } = await import('/src/cartes/export.ts')
              const card = await engrave(printInfo(edition, { kind: 'demo' }, publicSite))
              await save(card, format)
            },
            { edition, publicSite, format },
          ),
        ])
        const name = file.suggestedFilename()
        if (!name.startsWith('Super-Orto-carte-nebuleuse')) throw new Error('Carte inattendue')
        await file.saveAs('scripts/supports/' + name)
        console.log(name)
      }
      continue
    }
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
