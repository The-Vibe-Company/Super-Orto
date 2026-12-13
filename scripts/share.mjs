// Render a clean 1200 × 630 social card from the home page and the real WebGL model.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { finishes } from '../shared/crystal.ts'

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
    .land-header nav,.land-header .land-nav-actions,.hero-actions,.prism-tools,.prism-hint,.prism-deploy,.prism-pocket,.discover,.hero-copy p{display:none!important}
    .overline{font-size:15px;margin-bottom:26px}
    .hero h1{font-size:94px}
    .hero-copy{padding:90px 0 0}
    .sculpture{--focus:53%}
  `,
  })
  await page.waitForSelector('.sculpture[data-state="interactive"]')
  await page.evaluate(() => document.fonts.ready)
  if (!process.argv.includes('lamelles') && !process.argv.includes('nebuleuse'))
    await page.screenshot({ path: 'public/partage.jpg', quality: 94, type: 'jpeg' })
  else {
    if (process.argv.includes('nebuleuse')) {
      await page.locator('.prism-finishes button[aria-label="Nébuleuse"]').evaluate((b) => b.click())
      await page.waitForSelector('canvas[data-nebula="ready"]')
      await page.waitForTimeout(740)
      await page.screenshot({ path: 'public/nebuleuse.jpg', quality: 94, type: 'jpeg' })
    }
    await page.locator('.prism-deploy').evaluate((button) => button.click())
    await page.locator('canvas[data-opening="100"]').waitFor()
    for (const [i, finish] of finishes.entries()) {
      if (process.argv.includes('nebuleuse') && finish !== 'nebuleuse') continue
      await page
        .locator('.prism-finishes button')
        .nth(i)
        .evaluate((b) => b.click())
      if (finish === 'nebuleuse') await page.waitForSelector('canvas[data-nebula="ready"]')
      await page.waitForTimeout(540)
      await page.screenshot({ path: 'public/lamelles/' + finish + '.jpg', quality: 92, type: 'jpeg' })
    }
  }
} finally {
  await browser.close()
}
