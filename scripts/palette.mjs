// Fixed, fictional demonstration for public link previews. The actual
// selection is encoded only in the palette URL and on the local PNG.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
})
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' })
  await page.goto('http://127.0.0.1:5179/couleurs')
  await page.waitForSelector('.colour-view canvas')
  await page.addStyleTag({
    content: `
    .colour-bar :not(.brand):is(a,button), .colour-details,.colour-controls,.colour-fine{display:none}
    .colour-room .colour-bar{position:absolute;top:52px;left:62px;padding:0}
    .colour-bar .brand{font-size:35px}
    .colour-room .colour-layout{display:block;width:100%;margin:0}
    .colour-title{position:absolute;left:57px;top:204px;text-align:left;}
    .colour-title h1{font-size:96px;line-height:1.06}
    .colour-title h1 em{display:block;font-size:1.16em}
    .colour-title p{font-size:18px;margin-left:6px;margin-bottom:25px}
    .colour-object{position:absolute;left:503px;right:12px;top:60px;height:508px;margin:0;}
    .colour-shadow{bottom:14%;}
    .colour-view{transform:rotate(-5deg)}
  `,
  })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(380)
  await page.screenshot({ path: 'public/palette.jpg', type: 'jpeg', quality: 94 })
} finally {
  await browser.close()
}
