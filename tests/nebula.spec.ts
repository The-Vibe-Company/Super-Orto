import { test, expect, type Page } from '@playwright/test'
import { button, noOverflow } from './fixture'

const face = (page: Page) => page.locator('.prism-shape canvas')
const glow = (page: Page) => button(page, 'Nébuleuse')
const surface = (page: Page, index: number) =>
  expect(face(page)).toHaveAttribute('data-finish', String(index), { timeout: 15000 })
const observe = async (page: Page) =>
  page.addInitScript(() => {
    const worker = window.Worker
    window.Worker = class extends worker {
      constructor(...args: ConstructorParameters<typeof Worker>) {
        super(...args)
        if (String(args[0]).includes('nebula.worker')) {
          const record = document.documentElement.dataset
          record.nebula = String(Number(record.nebula || 0) + 1)
        }
      }
    }
    const draw = WebGL2RenderingContext.prototype.drawArrays
    WebGL2RenderingContext.prototype.drawArrays = function (...args) {
      if (
        args[0] === this.POINTS &&
        [10800, 20480].includes(args[2]) &&
        this.canvas instanceof HTMLCanvasElement
      ) {
        this.canvas.dataset.stars = String(Number(this.canvas.dataset.stars || 0) + 1)
      }
      return draw.apply(this, args)
    }
  })

test('Nébuleuse · le calcul reste facultatif et le champ d’étoiles est partagé avec le sourire', async ({
  page,
}) => {
  test.setTimeout(52000)
  const errors: string[] = [],
    modules: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname
    if (/\/(space|nebula\.worker|nebula|stellar|orbit)(?:[.-])/.test(path)) modules.push(path)
  })
  await observe(page)
  await page.goto('/')
  await surface(page, 0)
  await button(page, 'Nacre').click()
  await surface(page, 1)
  await button(page, 'Empreinte').click()
  await surface(page, 2)
  expect(modules).toEqual([])
  const html = page.locator('html')
  expect(await html.getAttribute('data-nebula')).toBeNull()
  await glow(page).click()
  await surface(page, 3)
  await expect(html).toHaveAttribute('data-nebula', '1')
  await expect(face(page)).toHaveAttribute('data-stars', /^[1-9]/)
  const before = await face(page).screenshot()
  await face(page).press('ArrowRight')
  await expect(face(page)).toHaveAttribute('aria-valuenow', '15')
  expect((await face(page).screenshot()).equals(before)).toBe(false)
  const paused = await face(page).getAttribute('data-stars')
  await page.waitForTimeout(330)
  expect(await face(page).getAttribute('data-stars')).toEqual(paused)
  await button(page, 'Cristal').click()
  await surface(page, 0)
  await button(page, 'Déployer la sculpture en lamelles').click()
  await expect(face(page)).toHaveAttribute('data-opening', '100', { timeout: 12000 })
  const stellarFrames = () => face(page).getAttribute('data-stars').then(Number)
  await glow(page).click()
  await surface(page, 3)
  const exposed = await stellarFrames()
  await page.getByRole('slider', { name: 'Écartement des lamelles' }).fill('63')
  await expect(face(page)).toHaveAttribute('data-opening', '63')
  await expect.poll(stellarFrames).toBeGreaterThan(exposed)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page
    .locator('#signature')
    .evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect(page.locator('.glass-mark img')).toHaveAttribute('src', /sourire-nebuleuse\.webp/)
  await expect(page.locator('.glass-mark canvas')).toHaveAttribute('data-stars', /^[1-9]/, {
    timeout: 15000,
  })
  await expect(html).toHaveAttribute('data-nebula', '1')
  expect(errors).toEqual([])
})

test('Nébuleuse · ouvrir une vue intacte et sa découpe, y compris sur téléphone', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 390, height: 844 })
  const res = await page.goto('/?sculpture=nebuleuse.0')
  await surface(page, 3)
  const html = await res!.text()
  if (!html.includes('/@vite/client')) {
    expect(html).toContain('/nebuleuse.jpg')
    expect(html).toContain('href="/nebuleuse-mini.webp"')
    expect(html).not.toContain('href="/cristal-mini.webp"')
  }
  await expect(glow(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Déployer la sculpture en lamelles')).toHaveAttribute(
    'aria-expanded',
    'false',
  )
  await noOverflow(page)
  const open = await page.goto('/?sculpture=nebuleuse.72.30.-6')
  await surface(page, 3)
  await expect(face(page)).toHaveAttribute('data-opening', '72', { timeout: 12000 })
  await expect(face(page)).toHaveAttribute('aria-valuenow', '30')
  if (!html.includes('/@vite/client')) expect(await open!.text()).toContain('/lamelles/nebuleuse.jpg')
  await page.setViewportSize({ width: 320, height: 645 })
  await noOverflow(page)
  await button(page, 'Réunir les lamelles').click()
  await expect(face(page)).toHaveAttribute('data-opening', '0')
  expect(errors).toEqual([])
})

test('Nébuleuse · changer de matière pendant le calcul ne réactive pas la galaxie', async ({ page }) => {
  await observe(page)
  await page.goto('/')
  await surface(page, 0)
  await page.locator('.prism-finishes').evaluate((el) => {
    const [, , scan, sky] = el.querySelectorAll('button')
    sky.click()
    setTimeout(() => scan.click(), 10)
  })
  await surface(page, 2)
  await expect(face(page)).toHaveAttribute('data-nebula', 'ready', { timeout: 10000 })
  await surface(page, 2)
  await expect(glow(page)).toHaveAttribute('aria-pressed', 'false')
  await glow(page).click()
  await surface(page, 3)
  await expect(page.locator('html')).toHaveAttribute('data-nebula', '1')
})
test('Nébuleuse · les étoiles se déplacent avec les lamelles puis la pause arrête le dessin', async ({
  page,
}) => {
  test.setTimeout(40000)
  await observe(page)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/?sculpture=nebuleuse.0')
  await surface(page, 3)
  await button(page, 'Déployer la sculpture en lamelles').click()
  await expect(face(page)).toHaveAttribute('data-opening', '100', { timeout: 14000 })
  const frames = () => face(page).getAttribute('data-stars').then(Number)
  await expect.poll(frames).toBeGreaterThan(6)
  await button(page, 'Mettre l’animation en pause').click()
  await expect(button(page, 'Animer la dent')).toBeVisible()
  await page.waitForTimeout(500)
  const stopped = await frames()
  await page.waitForTimeout(335)
  expect(await frames()).toBe(stopped)
  await expect(face(page)).toHaveAttribute('data-finish', '3')
})
