import { test, expect, type Page } from '@playwright/test'
import { button, noOverflow } from './fixture'
const bottom = (page: Page) =>
  page
    .locator('#signature')
    .evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
const assets = (path: string) =>
  /\/(signature|emblem\.worker)(?:-[a-zA-Z0-9_-]+)?\.(?:ts|js)$/.test(new URL(path).pathname)
const replay = 'Rejouer l’animation du sourire'
const start = async (page: Page) => {
  await page.goto('/')
  await expect(page.locator('.sculpture')).toHaveAttribute('data-state', 'interactive', {
    timeout: 15000,
  })
}
test('Le sourire reprend la matière de la dent et suspend son tracé 3D hors écran et après la dernière image', async ({
  page,
}) => {
  test.setTimeout(50000)
  const requests: string[] = []
  const errors: string[] = []
  page.on('request', (req) => {
    if (assets(req.url())) requests.push(req.url())
  })
  page.on('pageerror', (err) => errors.push(err.message))
  await page.addInitScript(() => {
    const draw = WebGL2RenderingContext.prototype.drawElements
    WebGL2RenderingContext.prototype.drawElements = function (...args) {
      if (this.canvas instanceof HTMLCanvasElement && this.canvas.closest('.glass-mark')) {
        const record = this.canvas.dataset
        record.frames = String(Number(record.frames || 0) + 1)
      }
      return draw.apply(this, args)
    }
  })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 1280, height: 840 })
  await start(page)
  const canvas = page.locator('.glass-mark canvas')
  const count = async () => Number(await canvas.getAttribute('data-frames'))
  const img = page.locator('.glass-mark img')
  expect(requests).toHaveLength(0)
  await expect(img).not.toHaveAttribute('src', /.+/)
  await button(page, 'Nacre').click()
  await bottom(page)
  await expect(img).toHaveAttribute('src', /sourire-nacre\.webp/)
  await expect(canvas).toHaveAttribute('data-state', 'playing', { timeout: 12000 })
  await expect(button(page, replay)).toBeVisible()
  expect(requests.length).toBeGreaterThan(0)
  await expect(canvas).toHaveAttribute('data-state', 'still', { timeout: 9000 })
  const frames = await count()
  expect(frames).toBeGreaterThan(5)
  await page.waitForTimeout(330)
  expect(await count()).toEqual(frames)
  await button(page, replay).press('Enter')
  await expect(canvas).toHaveAttribute('data-state', 'playing')
  await expect.poll(count).toBeGreaterThan(frames)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await expect(canvas).toHaveAttribute('width', '1')
  await button(page, 'Empreinte').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await bottom(page)
  await expect(img).toHaveAttribute('src', /sourire-empreinte\.webp/)
  await expect(canvas).toHaveAttribute('data-state', 'playing', { timeout: 10000 })
  await noOverflow(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(button(page, replay)).toHaveCount(0)
  await expect(canvas).toHaveAttribute('width', '1')
  await expect(img).toHaveCSS('opacity', '1')
  await page.getByRole('link', { name: 'Sculptures 3D', exact: true }).click()
  await expect(page).toHaveURL(/immersion\?vue=2000\.0\.0\.0\.0$/)
  await expect(page.getByRole('slider', { name: 'Transformation 3D' })).toHaveValue('200')
  expect(errors).toEqual([])
})

test('Le rendu fixe est disponible avec la pause, les animations réduites ou les économies de données', async ({
  page,
}) => {
  const requests: string[] = []
  page.on('request', (req) => {
    if (assets(req.url())) requests.push(req.url())
  })
  await page.setViewportSize({ width: 320, height: 735 })
  await start(page)
  await button(page, 'Empreinte').click()
  await bottom(page)
  const img = page.locator('.glass-mark img')
  await expect(img).toHaveAttribute('src', /sourire-empreinte\.webp/)
  await img.evaluate((el: HTMLImageElement) => el.decode())
  await expect(button(page, replay)).toHaveCount(0)
  await noOverflow(page)
  expect(requests).toHaveLength(0)
  await page.goto('about:blank')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await start(page)
  await button(page, 'Mettre l’animation en pause').click()
  await bottom(page)
  await expect(img).toHaveAttribute('src', /sourire\.webp/)
  await expect(button(page, replay)).toHaveCount(0)
  expect(requests).toHaveLength(0)
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', { value: { saveData: true } })
  })
  await page.goto('/#signature')
  await expect(img).toHaveAttribute('src', /sourire\.webp/)
  await img.evaluate((el: HTMLImageElement) => el.decode())
  await expect(button(page, replay)).toHaveCount(0)
  expect(requests).toHaveLength(0)
  await page.locator('#signature').getByRole('link', { name: 'Ouvrir la démo' }).click()
  await expect(page).toHaveURL(/\/demo$/)
})

test('Si la 3D de fin se coupe, les deux actions et la version fixe restent accessibles', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/#signature')
  await expect(button(page, replay)).toBeVisible({ timeout: 15000 })
  const canvas = page.locator('.glass-mark canvas')
  await canvas.evaluate((el: HTMLCanvasElement) => {
    const extension = el.getContext('webgl2')?.getExtension('WEBGL_lose_context')
    if (extension) extension.loseContext()
    else el.dispatchEvent(new Event('webglcontextlost'))
  })
  await expect(button(page, replay)).toHaveCount(0)
  await expect(page.locator('.glass-mark img')).toHaveCSS('opacity', '1')
  await expect(page.locator('#signature .hero-actions a')).toHaveCount(2)
  await page.locator('#signature').getByRole('link', { name: 'Créer un compte' }).click()
  await expect(page).toHaveURL(/\/inscription$/)
  expect(errors).toEqual([])
})
