// Render a clean 1200 × 630 social card from the home page and the real WebGL model.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'

const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' })
  await page.goto('http://127.0.0.1:5179/', { waitUntil: 'networkidle' })
  await page.addStyleTag({
    content: `
    .nightfall{--opening:630px;--nav-h:0px;--deck:0px;--art:655px}
    .nightfall .land-header{position:absolute;top:82px;left:6.7%;height:auto;width:auto}
    .land-header .brand{font-size:34px}
    .land-header .brand-mark{width:53px}
    .land-header nav,.land-header .land-nav-actions,.hero-actions,.prism-tools,.prism-hint,.discover,.hero-copy p{display:none!important}
    .overline{font-size:15px;margin-bottom:26px}
    .hero h1{font-size:94px}
    .hero-copy{padding:90px 0 0}
    .sculpture{--focus:53%}
  `,
  })
  await page.waitForSelector('.sculpture[data-state="interactive"]')
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: 'public/partage.jpg', quality: 94, type: 'jpeg' })
} finally {
  await browser.close()
}
