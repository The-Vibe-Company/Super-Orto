import { test, expect, type Page } from '@playwright/test'
import { button, noOverflow } from './fixture'

const face = (page: Page) => page.locator('.prism-shape canvas')
function transfers(page: Page) {
  const calls: string[] = []
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname
    if (/\/glide(?:-[\w-]+)?\.(?:ts|js)$/.test(path)) calls.push(path)
  })
  return calls
}
async function live(page: Page, path = '/') {
  await page.goto(path)
  await expect(page.locator('.sculpture')).toHaveAttribute('data-state', 'interactive', {
    timeout: 15000,
  })
}
async function running(page: Page) {
  await expect(face(page)).toHaveAttribute('data-gliding', 'true', { timeout: 8000 })
}
async function stopped(page: Page) {
  await expect(face(page)).not.toHaveAttribute('data-gliding', 'true', { timeout: 9000 })
}
test('Le ruban lumineux passe une seule fois dans le volume du cristal, sans lecture automatique de film', async ({
  page,
}) => {
  const calls = transfers(page)
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 1216, height: 830 })
  await page.addInitScript(() => {
    const draw = WebGL2RenderingContext.prototype.drawArraysInstanced
    WebGL2RenderingContext.prototype.drawArraysInstanced = function (...args) {
      if (
        this.canvas instanceof HTMLCanvasElement &&
        this.canvas.matches('.prism-shape canvas[data-gliding]')
      ) {
        const data = this.canvas.dataset
        data.ribbons = String(Number(data.ribbons || 0) + 1)
        if (!this.isEnabled(this.DEPTH_TEST) || this.getError() !== this.NO_ERROR) data.failed = 'true'
      }
      return Reflect.apply(draw, this, args)
    }
  })
  await live(page)
  await running(page)
  const canvas = face(page)
  const count = async () => Number(await canvas.getAttribute('data-ribbons'))
  await expect.poll(count).toBeGreaterThan(2)
  await expect(page.getByRole('link', { name: 'Voir la démo', exact: true })).toBeVisible()
  await expect(page.locator('video')).toHaveCount(0)
  await stopped(page)
  const complete = await count()
  await expect(canvas).not.toHaveAttribute('data-failed', 'true')
  await button(page, 'Mettre l’animation en pause').click()
  await button(page, 'Animer la dent').click()
  await page.waitForTimeout(330)
  await stopped(page)
  expect(await count()).toEqual(complete)
  expect(calls).toHaveLength(1)
  expect(errors).toEqual([])
})

test('Un geste, la pause et le défilement donnent immédiatement la main au visiteur sur mobile', async ({
  page,
}) => {
  test.setTimeout(52000)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 390, height: 844 })
  await live(page)
  await running(page)
  await face(page).press('ArrowRight')
  await stopped(page)
  await expect(face(page)).toHaveAttribute('aria-valuenow', '15')
  await noOverflow(page)
  await live(page)
  await running(page)
  await button(page, 'Mettre l’animation en pause').click()
  await stopped(page)
  await expect(button(page, 'Animer la dent')).toBeVisible()
  await live(page)
  await running(page)
  await page.evaluate(() => window.scrollTo({ top: innerHeight * 0.45, behavior: 'instant' }))
  await stopped(page)
  await expect(page.locator('.prism-stream')).toHaveAttribute('data-flow', 'active', { timeout: 8500 })
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await stopped(page)
})

test('Le ruban ne se charge pas pour une vue partagée, en mouvement réduit ou en économie de données', async ({
  page,
}) => {
  const calls = transfers(page)
  await live(page)
  await expect(button(page, 'Animer la dent')).toBeVisible()
  await stopped(page)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(button(page, 'Mettre l’animation en pause')).toBeVisible()
  await live(page, '/?sculpture=cristal.100')
  await expect(face(page)).toHaveAttribute('data-opening', '100', { timeout: 12500 })
  await stopped(page)
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true }),
  )
  await live(page)
  await expect(button(page, 'Mettre l’animation en pause')).toBeVisible()
  await page.waitForTimeout(280)
  await stopped(page)
  expect(calls).toEqual([])
})

test('Une interruption au chargement du ruban laisse la sculpture et les lamelles utilisables', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  const calls = transfers(page)
  await page.route(/\/glide(?:-[\w-]+)?\.(?:ts|js)(\?|$)/, (route) => route.abort())
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await live(page)
  await expect.poll(() => calls.length).toBeGreaterThan(0)
  await stopped(page)
  await button(page, 'Déployer la sculpture en lamelles').click()
  await expect(face(page)).toHaveAttribute('data-opening', '100', { timeout: 13000 })
  await button(page, 'Nacre').click()
  await expect(button(page, 'Nacre')).toHaveAttribute('aria-pressed', 'true')
  expect(errors).toEqual([])
})
