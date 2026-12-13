import { expect, test, type Page } from '@playwright/test'
import { button, noOverflow } from './fixture'

const advance = (page: Page, progress: number) =>
  page
    .locator('.nightfall')
    .evaluate(
      (hero: HTMLElement, k) => window.scrollTo({ top: k * hero.offsetHeight, behavior: 'instant' }),
      progress,
    )
const streamAsset = (path: string) =>
  /\/stream(?:-[a-zA-Z0-9_-]+)?\.(?:ts|js)$/.test(new URL(path).pathname)
const ready = async (page: Page) => {
  await page.goto('/')
  await expect(page.locator('.sculpture')).toHaveAttribute('data-state', 'interactive', {
    timeout: 15000,
  })
}
test('Les rubans suivent le défilement, la rotation et la pause puis libèrent leur surface', async ({
  page,
}) => {
  test.setTimeout(50000)
  const calls: string[] = []
  const errors: string[] = []
  page.on('request', (req) => {
    if (streamAsset(req.url())) calls.push(req.url())
  })
  page.on('pageerror', (err) => errors.push(err.message))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 1250, height: 875 })
  await page.addInitScript(() => {
    const draw = WebGL2RenderingContext.prototype.drawArraysInstanced
    WebGL2RenderingContext.prototype.drawArraysInstanced = function (...args) {
      if (this.canvas instanceof HTMLCanvasElement && this.canvas.classList.contains('prism-stream')) {
        const record = this.canvas.dataset
        record.frames = String(Number(record.frames || 0) + 1)
      }
      return draw.apply(this, args)
    }
  })
  await ready(page)
  const canvas = page.locator('.prism-stream')
  const count = async () => Number(await canvas.getAttribute('data-frames'))
  await expect(canvas).toHaveAttribute('width', '1')
  await expect(canvas).toHaveCSS('pointer-events', 'none')
  expect(calls).toHaveLength(0)
  await advance(page, 0.46)
  await expect(canvas).toHaveAttribute('data-flow', 'active', { timeout: 10000 })
  expect(calls).toHaveLength(1)
  expect(await canvas.evaluate((el: HTMLCanvasElement) => el.width)).toBeGreaterThan(200)
  const first = await count()
  await page.getByRole('slider', { name: 'Rotation de la dent en 3D' }).press('ArrowRight')
  await expect.poll(count).toBeGreaterThan(first)
  await button(page, 'Nacre').click()
  await expect(button(page, 'Nacre')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Mettre l’animation en pause').click()
  await expect(canvas).toHaveAttribute('data-flow', 'idle')
  await expect(canvas).toHaveAttribute('width', '1')
  await advance(page, 0.54)
  await button(page, 'Animer la dent').click()
  await expect(canvas).toHaveAttribute('data-flow', 'active')
  await page.locator('#faq').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }))
  await expect(canvas).toHaveAttribute('data-flow', 'idle')
  await expect(canvas).toHaveAttribute('width', '1')
  const offscreen = await count()
  await page.waitForTimeout(330)
  expect(await count()).toEqual(offscreen)
  await page.setViewportSize({ width: 390, height: 844 })
  await advance(page, 0.62)
  await expect(canvas).toHaveAttribute('data-flow', 'active')
  await noOverflow(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(canvas).toHaveAttribute('data-flow', 'idle')
  await expect(canvas).toBeHidden()
  expect(calls).toHaveLength(1)
  expect(errors).toEqual([])
})

test('Sans animation ou en économie de données, la transition ne se charge pas', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (req) => {
    if (streamAsset(req.url())) requests.push(req.url())
  })
  await ready(page)
  await advance(page, 0.47)
  await button(page, 'Animer la dent').click()
  await expect(button(page, 'Mettre l’animation en pause')).toBeVisible()
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', { value: { saveData: true } })
  })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.reload()
  await expect(page.locator('.sculpture')).toHaveAttribute('data-state', 'interactive', {
    timeout: 15000,
  })
  await advance(page, 0.61)
  await button(page, 'Empreinte').click()
  await expect(button(page, 'Empreinte')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.prism-stream')).toHaveAttribute('width', '1')
  expect(requests).toEqual([])
})

test('Si le deuxième contexte WebGL manque, la sculpture et les cinq onglets restent accessibles', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (kind: string, ...options: unknown[]) {
        if (kind === 'webgl2' && this.classList.contains('prism-stream')) {
          this.dataset.unavailable = 'yes'
          return null
        }
        return Reflect.apply(get, this, [kind, ...options])
      },
    })
  })
  await ready(page)
  await advance(page, 0.51)
  await expect(page.locator('.prism-stream')).toHaveAttribute('data-unavailable', 'yes', {
    timeout: 10000,
  })
  await button(page, 'Nacre').click()
  await expect(page.locator('.sculpture')).toHaveAttribute('data-state', 'interactive')
  const choices = page.getByRole('group', { name: 'Écrans du cabinet' }).getByRole('button')
  await expect(choices).toHaveCount(5)
  await choices.last().click()
  await expect(page.locator('.window-capture')).toHaveAttribute('href', '/fonctionnalites/bilan')
  expect(errors).toEqual([])
})
