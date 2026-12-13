import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { button, noOverflow } from './fixture'

const face = (page: Page) => page.locator('.prism-shape canvas')
const open = (page: Page) => button(page, 'Déployer la sculpture en lamelles')
const close = (page: Page) => button(page, 'Réunir les lamelles')
const gap = (page: Page) => page.getByRole('slider', { name: 'Écartement des lamelles' })
const share = (page: Page) => button(page, 'Copier le lien vers cette sculpture')
const visibleAt = async (page: Page, percent: number) =>
  expect(face(page)).toHaveAttribute('data-opening', String(percent), { timeout: 14000 })
const prepared = async (page: Page) =>
  expect(page.locator('.sculpture')).toHaveAttribute('data-state', 'interactive', { timeout: 14000 })

test('Les lamelles sont chargées au premier clic, tournent au clavier et se referment sans changer la surface', async ({
  page,
}) => {
  test.setTimeout(52000)
  const calls: string[] = [],
    errors: string[] = []
  // Vite serves a ?worker module and a ?worker_file script at the same
  // pathname in development. Count actual starts in both builds.
  await page.addInitScript(() => {
    const Engine = window.Worker
    window.Worker = class extends Engine {
      constructor(...args: ConstructorParameters<typeof Worker>) {
        super(...args)
        if (String(args[0]).includes('sections.worker')) {
          const record = document.documentElement.dataset
          record.cuts = String(Number(record.cuts || 0) + 1)
        }
      }
    }
  })
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('request', (r) => {
    const { pathname } = new URL(r.url())
    if (/split[-.]|sections\.worker|\/lamelles\/|\/api\//.test(pathname)) calls.push(pathname)
  })
  await page.setViewportSize({ width: 1281, height: 862 })
  await page.goto('/')
  await prepared(page)
  const art = page.locator('.prism-shape')
  const before = await art.screenshot()
  expect(calls).toEqual([])
  expect(await page.locator('html').getAttribute('data-cuts')).toBeNull()
  await open(page).click()
  await visibleAt(page, 100)
  const opened = await art.screenshot()
  expect(opened.equals(before)).toBe(false)
  expect(calls.some((url) => url.includes('sections.worker'))).toBe(true)
  await expect(page.locator('html')).toHaveAttribute('data-cuts', '1')
  const firstLoad = calls.slice()
  expect(calls.some((url) => url.startsWith('/api/') || url.startsWith('/lamelles/'))).toBe(false)
  await gap(page).press('ArrowLeft')
  await visibleAt(page, 99)
  await gap(page).fill('38')
  await visibleAt(page, 38)
  await face(page).press('ArrowRight')
  await expect(face(page)).toHaveAttribute('aria-valuenow', '15')
  await gap(page).press('Home')
  await visibleAt(page, 0)
  await face(page).press('Home')
  await expect(face(page)).toHaveAttribute('aria-valuenow', '0')
  await gap(page).press('End')
  await visibleAt(page, 100)
  for (const name of ['Nacre', 'Empreinte', 'Nébuleuse', 'Cristal']) {
    await button(page, name).click()
    await expect(button(page, name)).toHaveAttribute('aria-pressed', 'true')
    if (name === 'Nébuleuse') await expect(face(page)).toHaveAttribute('data-finish', '3')
    if (name !== 'Cristal') expect((await art.screenshot()).equals(opened)).toBe(false)
  }
  await close(page).click()
  await visibleAt(page, 0)
  await expect(gap(page)).toHaveCount(0)
  await page.mouse.move(2, 2)
  await expect.poll(async () => (await art.screenshot()).equals(before)).toBe(true)
  await open(page).click()
  await visibleAt(page, 100)
  await expect(page.locator('html')).toHaveAttribute('data-cuts', '1')
  expect(calls).toEqual(firstLoad)
  expect(errors).toEqual([])
})
test('Un partage reprend la matière, le réglage et la rotation uniquement. Les commandes restent accessibles sur téléphone et tablette', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(52000)
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async () => {
          throw new Error('Choix manuel')
        },
      },
    })
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?sculpture=nacre.80.30.-2&ancienne=recherche#haut')
  await visibleAt(page, 80)
  await expect(button(page, 'Nacre')).toHaveAttribute('aria-pressed', 'true')
  await expect(face(page)).toHaveAttribute('aria-valuenow', '30')
  await face(page).press('ArrowRight')
  await expect(face(page)).toHaveAttribute('aria-valuenow', '45')
  await gap(page).fill('53')
  await visibleAt(page, 53)
  await share(page).click()
  const address = page.getByLabel('Lien de la sculpture', { exact: true })
  const url = baseURL + '/?sculpture=nacre.53.45.-2'
  await expect(address).toHaveValue(url)
  await address.press('Escape')
  await expect(address).toHaveCount(0)
  await expect(share(page)).toBeFocused()
  await page.goto(url)
  await visibleAt(page, 53)
  await expect(face(page)).toHaveAttribute('aria-valuenow', '45')
  await expect(gap(page)).toHaveValue('53')
  for (const [width, height] of [
    [390, 844],
    [320, 663],
    [581, 880],
    [781, 675],
    [800, 1280],
    [850, 880],
    [971, 735],
    [1281, 855],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    await noOverflow(page)
    const issue = await page.evaluate(() => {
      const keys = [
        '.prism-hint input',
        '.prism-links',
        '.prism-tools button',
        '.prism-immersion',
        '.prism-deploy',
        '.prism-pocket',
      ]
      return [...document.querySelectorAll(keys.join(','))]
        .filter((el) => {
          const b = el.getBoundingClientRect()
          const x = b.left + b.width * 0.5,
            y = b.top + b.height * 0.5
          return (
            b.left < 0 ||
            b.right > innerWidth ||
            (y < innerHeight && !el.contains(document.elementFromPoint(x, y)))
          )
        })
        .map((el) => el.className)
    })
    expect.soft(issue, String(width)).toEqual([])
    if (width === 390 || width === 1440) {
      const result = await new AxeBuilder({ page })
        .include('.nightfall')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect
        .soft(result.violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]))
        .toEqual([])
    }
  }
})
test('L’ouverture suit le mouvement, garde le réglage au défilement et respecte une mise en pause', async ({
  page,
}) => {
  test.setTimeout(48000)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    const draw = WebGL2RenderingContext.prototype.drawElements
    WebGL2RenderingContext.prototype.drawElements = function (...args) {
      if (this.canvas instanceof HTMLCanvasElement && this.canvas.closest('.prism-shape')) {
        const record = this.canvas.dataset
        record.draws = String(Number(record.draws || 0) + 1)
        if (Number(record.opening) > 0 && Number(record.opening) < 100) record.between = 'true'
      }
      return Reflect.apply(draw, this, args)
    }
  })
  await page.goto('/?sculpture=cristal.100')
  await visibleAt(page, 100)
  await expect(face(page)).toHaveAttribute('data-between', 'true')
  await page.evaluate(() => window.scrollTo({ top: innerHeight * 0.34, behavior: 'instant' }))
  await expect(page.locator('.prism-stream')).toHaveAttribute('data-flow', 'active')
  await visibleAt(page, 100)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await close(page).click()
  await expect.poll(async () => Number(await face(page).getAttribute('data-opening'))).toBeLessThan(85)
  await open(page).click()
  await visibleAt(page, 100)
  await button(page, 'Mettre l’animation en pause').click()
  await expect(button(page, 'Animer la dent')).toBeVisible()
  await page.waitForTimeout(470)
  const draws = await face(page).getAttribute('data-draws')
  await page.waitForTimeout(370)
  expect(await face(page).getAttribute('data-draws')).toBe(draws)
  expect(errors).toEqual([])
})
test('Sans WebGL les onze lamelles et les quatre matières restent réglables à partir des vues précalculées', async ({
  page,
}) => {
  const assets: string[] = []
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname
    if (path.startsWith('/lamelles/')) assets.push(path)
  })
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (kind: string, ...args: unknown[]) {
        return kind === 'webgl2' ? null : Reflect.apply(get, this, [kind, ...args])
      },
    })
  })
  await page.goto('/')
  await expect(page.locator('.sculpture')).toHaveAttribute('data-state', 'fallback')
  expect(assets).toEqual([])
  await open(page).click()
  const poster = page.locator('.prism-shape img')
  await expect(poster).toHaveAttribute('src', '/lamelles/cristal-100.webp')
  await poster.evaluate((el: HTMLImageElement) => el.decode())
  await gap(page).press('ArrowLeft')
  await expect(gap(page)).toHaveValue('90')
  await expect(poster).toHaveAttribute('src', '/lamelles/cristal-90.webp')
  await poster.evaluate((el: HTMLImageElement) => el.decode())
  await button(page, 'Empreinte').click()
  await poster.evaluate((el: HTMLImageElement) => el.decode())
  await button(page, 'Nébuleuse').click()
  await poster.evaluate((el: HTMLImageElement) => el.decode())
  expect(assets).toEqual([
    '/lamelles/cristal-100.webp',
    '/lamelles/cristal-90.webp',
    '/lamelles/empreinte-90.webp',
    '/lamelles/nebuleuse-90.webp',
  ])
  await close(page).click()
  await expect(poster).toHaveAttribute('src', '/nebuleuse.webp')
  await page.goto('/?sculpture=nacre.72')
  await expect(poster).toHaveAttribute('src', '/lamelles/nacre-70.webp')
  await expect(gap(page)).toHaveValue('70')
  await expect(page.getByRole('link', { name: 'Voir la démo', exact: true })).toBeVisible()
})

test('Une découpe interrompue peut être relancée et la perte du contexte conserve la matière et le réglage disponible le plus proche', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.addInitScript(() => {
    const Engine = window.Worker
    let blocked = true
    window.Worker = class extends Engine {
      constructor(...args: ConstructorParameters<typeof Worker>) {
        if (blocked && String(args[0]).includes('sections.worker')) {
          blocked = false
          throw Error('Découpe indisponible sur ce poste')
        }
        super(...args)
      }
    }
  })
  await page.goto('/?sculpture=cristal.35')
  const retry = button(page, 'Réessayer de déployer le cristal')
  await expect(retry).toBeVisible({ timeout: 14500 })
  await face(page).press('ArrowRight')
  await expect(face(page)).toHaveAttribute('aria-valuenow', '15')
  await retry.click()
  await visibleAt(page, 100)
  await button(page, 'Nacre').click()
  await gap(page).fill('77')
  await visibleAt(page, 77)
  await face(page).evaluate((el: HTMLCanvasElement) => {
    const ext = el.getContext('webgl2')?.getExtension('WEBGL_lose_context')
    if (ext) ext.loseContext()
    else el.dispatchEvent(new Event('webglcontextlost'))
  })
  await expect(page.locator('.sculpture')).toHaveAttribute('data-state', 'fallback')
  const poster = page.locator('.prism-shape img')
  await expect(poster).toHaveAttribute('src', '/lamelles/nacre-80.webp')
  await poster.evaluate((el: HTMLImageElement) => el.decode())
  await gap(page).press('ArrowRight')
  await expect(poster).toHaveAttribute('src', '/lamelles/nacre-90.webp')
  await close(page).click()
  await expect(poster).toHaveAttribute('src', '/nacre.webp')
  expect(errors).toEqual([])
})
