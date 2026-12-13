// Generate the product tour from a fresh local demo with wholly fictional content.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
import { topics, guidePath } from '../shared/guide.ts'
const baseURL = 'http://127.0.0.1:5179'
const destination = 'public/visite'
const subset = process.argv.slice(2)
const browser = await chromium.launch(
  existsSync('/usr/bin/chromium') ? { executablePath: '/usr/bin/chromium' } : {},
)
const context = await browser.newContext({
  baseURL,
  locale: 'fr-FR',
  timezoneId: 'Europe/Paris',
  reducedMotion: 'reduce',
})
const headers = { origin: baseURL }
try {
  const open = await context.request.post('/api/auth/sign-in/anonymous', { data: {}, headers })
  if (!open.ok()) throw Error('Démonstration locale indisponible')
  const me = await (await context.request.get('/api/me')).json()
  if (!me.user.demoUntil || me.clinics.length !== 1 || me.clinics[0].name !== 'Cabinet Azur')
    throw Error('Aperçus réservés au cabinet de démonstration')
  const people = await (
    await context.request.get('/api/clinics/' + me.clinics[0].id + '/patients')
  ).json()
  if (people.length !== 16 || !people.every((p) => p.isExample)) throw Error('Exemples manquants')
  await mkdir(destination, { recursive: true })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (err) => errors.push(err))
  for (const t of topics.filter((t) => !subset.length || subset.includes(t.slug))) {
    for (const mobile of [false, true]) {
      const width = mobile ? 390 : 1440,
        height = mobile ? 844 : 960
      await page.setViewportSize({ width, height })
      await page.goto(t.slug === 'consultation' ? '/consultation' : guidePath(t, people))
      await page
        .locator(t.slug === 'consultation' ? '.screen-progress h2' : 'main h1')
        .first()
        .waitFor({ timeout: 8000 })
      await page.addStyleTag({
        content: '.trial-bar{display:none!important}.app-sidebar .trial-note{display:none!important}',
      })
      if (['disponibilites', 'chronologie'].includes(t.slug)) {
        const target = page.locator(t.slug === 'disponibilites' ? '.vacancy-board' : '.trace-view')
        await target.waitFor({ timeout: 8000 })
        await page.evaluate(() => document.fonts.ready)
        if (t.slug === 'chronologie' || mobile)
          await page
            .locator(t.slug === 'disponibilites' ? '.vacancy-pills' : '.trace-view')
            .evaluate((e) =>
              window.scrollTo({
                top: e.getBoundingClientRect().top + scrollY - 82,
                behavior: 'instant',
              }),
            )
      }
      if (t.slug === 'departs') {
        await page.locator('.exit-ticket').waitFor()
        await page.evaluate(() => document.fonts.ready)
        if (mobile)
          await page.locator('.exit-ticket').evaluate((el) =>
            window.scrollTo({
              top: el.getBoundingClientRect().top + scrollY - 87,
              behavior: 'instant',
            }),
          )
      }
      if (t.slug === 'couleurs') {
        await page.locator('.wish-tools').waitFor({ timeout: 15000 })
        await page.getByRole('button', { name: 'Séparer', exact: true }).click()
      }
      if (t.slug === 'reprise') {
        await page.locator('.oi-line.ready.selected').nth(2).waitFor({ timeout: 12000 })
      }
      if (t.slug === 'passages') {
        await page.getByRole('button', { name: 'Passage suivant' }).click()
        await page.locator('.station-line canvas[data-pose=still]').waitFor({ timeout: 8000 })
        await page.evaluate(() => document.fonts.ready)
        if (mobile)
          await page.locator('.round-board').evaluate((e) =>
            window.scrollTo({
              top: e.getBoundingClientRect().top + scrollY - 87,
              behavior: 'instant',
            }),
          )
      }
      if (t.slug === 'schema') {
        await page.locator('.oto[data-state=ready] canvas').waitFor({ timeout: 8000 })
        await page.evaluate(() => document.fonts.ready)
        await page
          .locator('.chart-layout')
          .evaluate((e) =>
            window.scrollTo({ top: e.getBoundingClientRect().top + scrollY - 87, behavior: 'instant' }),
          )
      }
      if (t.slug === 'imagerie') {
        await page.getByRole('dialog', { name: 'Exploration 3D' }).waitFor()
        await page.locator('dialog canvas').first().waitFor({ timeout: 8000 })
      }
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(360)
      await page.locator('.working').first().waitFor({ state: 'hidden', timeout: 5000 })
      if ((await page.locator('.error-box').count()) || errors.length)
        throw Error('Rendu incomplet · ' + t.slug)
      const image = await page.screenshot({ animations: 'disabled', caret: 'hide' })
      const path = destination + '/' + t.slug + (mobile ? '-mobile' : '') + '.webp'
      if (!mobile)
        await sharp(image)
          .resize(224)
          .webp({ quality: 79 })
          .toFile(destination + '/' + t.slug + '-mini.webp')
      const info = await sharp(image).webp({ quality: 91, smartSubsample: true }).toFile(path)
      console.log(path, info.width, info.height, Math.round(info.size / 1000) + ' Ko')
    }
  }
} finally {
  const r = await context.request.post('/api/auth/delete-anonymous-user', { data: {}, headers })
  await browser.close()
  if (!r.ok()) throw Error('Vérifier la fermeture de la démo locale.')
}
