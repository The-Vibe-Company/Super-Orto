import { expect, test } from '@playwright/test'
import { button, noOverflow } from './fixture'

test('Le cristal tourne au clavier et au pointeur, les matières et les aperçus fonctionnent sans compte', async ({
  page,
}) => {
  test.setTimeout(50000)
  const errors: string[] = []
  const calls: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('request', (req) => {
    if (new URL(req.url()).pathname.startsWith('/api/')) calls.push(req.method())
  })
  await page.setViewportSize({ width: 1200, height: 850 })
  await page.goto('/')
  const view = page.getByRole('slider', { name: 'Rotation de la dent en 3D' })
  await expect(view).toBeVisible({ timeout: 15000 })
  const getPixels = () => page.locator('.prism-shape').screenshot()
  const original = await getPixels()
  await expect(button(page, 'Animer la dent')).toBeVisible()
  await view.press('ArrowRight')
  await expect(view).toHaveAttribute('aria-valuenow', '15')
  await view.press('Home')
  await expect(view).toHaveAttribute('aria-valuenow', '0')
  const box = (await view.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.36, box.y + box.height * 0.52)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.63, box.y + box.height * 0.42, { steps: 4 })
  await page.mouse.up()
  await expect(view).not.toHaveAttribute('aria-valuenow', '0')
  await button(page, 'Réinitialiser la rotation').click()
  await expect(view).toHaveAttribute('aria-valuenow', '0')
  for (const name of ['Nacre', 'Empreinte']) {
    await button(page, name).click()
    await expect(button(page, name)).toHaveAttribute('aria-pressed', 'true')
    expect((await getPixels()).equals(original)).toBe(false)
  }
  await button(page, 'Animer la dent').click()
  await button(page, 'Mettre l’animation en pause').click()
  await expect(button(page, 'Animer la dent')).toBeVisible()
  const nav = page.getByRole('group', { name: 'Écrans du cabinet' })
  for (const [name, slug] of [
    ['Journée', 'journee'],
    ['Dossier', 'dossier'],
    ['Finances', 'finances'],
    ['Activité', 'bilan'],
  ]) {
    await nav.getByRole('button', { name }).click()
    await expect(page.locator('.window-capture')).toHaveAttribute('href', '/fonctionnalites/' + slug)
    await page.locator('.window-capture img').evaluate((img: HTMLImageElement) => img.decode())
    await expect(page.getByRole('link', { name: 'Essayer avec des patients fictifs' })).toHaveAttribute(
      'href',
      '/demo?module=' + slug,
    )
  }
  await nav.getByRole('button', { name: 'Planning' }).click()
  await expect(page.locator('#apercu')).toBeVisible()
  expect(calls).toEqual([])
  expect(errors).toEqual([])
})

test('Sans WebGL les matières restent visibles et les liens utilisables du petit téléphone à l’ordinateur', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (kind: string, ...args: unknown[]) {
        return kind === 'webgl2' ? null : Reflect.apply(get, this, [kind, ...args])
      },
    })
  })
  await page.goto('/')
  await expect(page.locator('.sculpture')).toHaveAttribute('data-state', 'fallback', { timeout: 10000 })
  await expect(page.getByRole('slider', { name: 'Rotation de la dent en 3D' })).toHaveCount(0)
  for (const title of ['Nacre', 'Empreinte', 'Cristal']) {
    await button(page, title).click()
    const img = page.locator('.prism-shape img')
    await expect(img).toHaveAttribute('src', '/' + title.toLowerCase() + '.webp')
    await img.evaluate((el: HTMLImageElement) => el.decode())
  }
  for (const [width, height] of [
    [320, 644],
    [360, 740],
    [390, 844],
    [430, 932],
    [540, 720],
    [768, 1024],
    [820, 1180],
    [844, 390],
    [900, 738],
    [1024, 768],
    [1280, 720],
    [1440, 900],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => document.fonts.ready)
    await noOverflow(page)
    for (const selector of [
      '.land-header',
      '.hero h1',
      '.hero-actions',
      '.landing footer',
      '.features-grid',
      '.tour',
      '.faq',
      '.imaging-demo',
      '.screen-switch',
    ]) {
      const delta = await page
        .locator(selector)
        .evaluateAll((els) => Math.max(...els.map((el) => el.scrollWidth - el.clientWidth)))
      expect.soft(delta, selector + ' ' + width).toBeLessThanOrEqual(1)
    }
    const bounds = await page.locator('.hero h1').boundingBox()
    expect.soft(bounds!.x + bounds!.width, width + ' titre').toBeLessThanOrEqual(width)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await button(page, 'Ouvrir le menu').click()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Ouvrir le menu')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('#links a').first()).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.locator('#links a').nth(1)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Ouvrir le menu')).toBeFocused()
  await page.getByRole('link', { name: 'Voir la démo', exact: true }).click()
  await expect(button(page, 'Ouvrir la démo')).toBeEnabled()
})
