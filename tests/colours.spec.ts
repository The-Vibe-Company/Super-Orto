import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { button, noOverflow } from './fixture'

test.use({ hasTouch: true })
async function inspect(page: Page) {
  await noOverflow(page)
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect
    .soft(audit.violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]))
    .toEqual([])
}
async function card(page: Page) {
  const box = page.locator('.colour-share')
  await expect(box.getByRole('img')).toBeVisible()
  const url = await box.getByRole('img').getAttribute('src')
  expect(url).toMatch(/^data:image\/png;base64,/)
  await box.getByRole('img').screenshot({ path: test.info().outputPath('code.png') })
  const save = page.waitForEvent('download')
  await button(page, 'Télécharger la carte PNG').click()
  const file = await save
  expect(file.suggestedFilename()).toBe('super-orto-palette.png')
  const target = test.info().outputPath('palette.png')
  await file.saveAs(target)
  const png = sharp(await readFile(target))
  const meta = await png.metadata()
  expect([meta.format, meta.width, meta.height]).toEqual(['png', 1440, 1920])
  const cast = await png
    .extract({ left: 104, top: 461, width: 1200, height: 500 })
    .raw()
    .toBuffer({ resolveWithObject: true })
  let ink = 0
  for (let i = 0; i < cast.data.length; i += cast.info.channels) if (cast.data[i] < 135) ink++
  expect(ink).toBeGreaterThan(35000)
}
for (const width of [1440, 390])
  test(
    'Partager uniquement le nuancier et retrouver les douze élastiques à ' + width + ' px',
    async ({ page, baseURL }) => {
      const net: string[] = [],
        errors: string[] = []
      page.on('request', (req) => {
        if (new URL(req.url()).pathname.startsWith('/api/')) net.push(req.method())
      })
      page.on('pageerror', (err) => errors.push(err.message))
      await page.setViewportSize({ width, height: width === 390 ? 844 : 940 })
      await page.goto('/couleurs?style=mzzz&dossier=exemple#note')
      const room = page.locator('.colour-room')
      await expect(room).toHaveAttribute('data-style', 'm4556679abcc1')
      await expect(room.locator('canvas')).toBeVisible({ timeout: 15000 })
      await expect(button(page, 'Annuler la dernière modification')).toBeDisabled()
      await button(page, 'Un sur deux').tap()
      await button(page, 'Iris').tap()
      await button(page, 'Série B').tap()
      await button(page, 'Menthe').tap()
      await expect(room).toHaveAttribute('data-style', 'm949494949494')
      await inspect(page)
      await button(page, 'Céramique').click()
      await button(page, 'Dent 11 · Menthe').click()
      await button(page, 'Fuchsia').click()
      await expect(room).toHaveAttribute('data-style', 'c94949b949494')
      await expect(room.locator('.colour-pin b')).toBeVisible()
      await expect(room.locator('.colour-pin b')).toHaveText('11')
      await button(page, 'Au hasard').click()
      await expect(room).not.toHaveAttribute('data-style', 'c94949b949494')
      await button(page, 'Annuler la dernière modification').click()
      await page.keyboard.press('Control+z')
      await expect(room).toHaveAttribute('data-style', 'c949494949494')
      await button(page, 'Rétablir la modification').press('Enter')
      await expect(room).toHaveAttribute('data-style', 'c94949b949494')
      await button(page, 'Garder ma palette').click()
      const share = page.getByRole('dialog')
      const url = baseURL + '/couleurs?style=c94949b949494'
      await expect(share.getByLabel('Lien de la palette')).toHaveValue(url)
      await card(page)
      await inspect(page)
      await button(page, 'Copier le lien').click()
      await expect(share.getByRole('status')).toContainText(/copi/i)
      await page.keyboard.press('Escape')
      await expect(share).toHaveCount(0)
      await expect(page).toHaveURL(url)
      await page.reload()
      await expect(button(page, 'Céramique')).toHaveAttribute('aria-pressed', 'true')
      await expect(button(page, 'Dent 11 · Fuchsia')).toBeVisible()
      await button(page, 'Sorbet').click()
      await expect(button(page, 'Sorbet')).toHaveAttribute('aria-pressed', 'true')
      await button(page, 'Cobalt').click()
      await expect(room).toHaveAttribute('data-style', 'c777777777777')
      expect(net).toEqual([])
      expect(errors).toEqual([])
    },
  )
test('Le modèle répond au glisser, au clavier, à la sélection directe et au passage en vue éclatée', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 840 })
  await page.goto('/couleurs')
  const scene = page.locator('.colour-view')
  const canvas = scene.locator('canvas')
  await expect(canvas).toHaveAttribute('data-engine', 'webgl', { timeout: 15000 })
  await button(page, 'Face').click()
  const { x, y, width, height } = (await scene.boundingBox())!
  const start = await scene.screenshot()
  await page.touchscreen.tap(x + width * 0.561, y + 0.608 * height)
  await expect(button(page, 'Un à un')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.colour-choice')).toContainText('21')
  await button(page, 'Coquelicot').click()
  await expect(button(page, 'Dent 21 · Coquelicot')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Tous').click()
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + width * 0.83, y + height * 0.69, { steps: 10 })
  await page.mouse.up()
  await expect(button(page, 'Tous')).toHaveAttribute('aria-pressed', 'true')
  await page.mouse.move(10, 10)
  const changed = await scene.screenshot()
  expect(changed.equals(start)).toBeFalsy()
  await scene.press('ArrowRight')
  await scene.press('+')
  const zoomed = await scene.screenshot()
  expect(zoomed.equals(changed)).toBeFalsy()
  await button(page, 'Vue éclatée').click()
  await expect(button(page, 'Réunir')).toHaveAttribute('aria-pressed', 'true')
  expect((await scene.screenshot()).equals(zoomed)).toBeFalsy()
  await button(page, 'Réunir').click()
  await expect(button(page, 'Vue éclatée')).toHaveAttribute('aria-pressed', 'false')
  await canvas.evaluate((el: HTMLCanvasElement) =>
    el.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext(),
  )
  await expect(canvas).toHaveAttribute('data-engine', 'canvas')
  await expect(canvas).toHaveAttribute('data-frame', 'still')
  await expect(button(page, 'Dent 21 · Coquelicot')).toBeVisible()
  await button(page, 'Vue éclatée').click()
  await expect(button(page, 'Réunir')).toBeVisible()
})
test('Sans accélération graphique, les couleurs, la rotation et la carte PNG restent disponibles à 320 px', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (name: string, ...args: unknown[]) {
        return name === 'webgl2' ? null : Reflect.apply(get, this, [name, ...args])
      },
    })
  })
  await page.setViewportSize({ width: 320, height: 590 })
  await page.goto('/couleurs?style=m000000000000')
  const canvas = page.locator('.colour-view canvas')
  await expect(canvas).toHaveAttribute('data-frame', 'still', { timeout: 15000 })
  async function redPixels() {
    return canvas.evaluate((el: HTMLCanvasElement) => {
      const p = el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data
      let red = 0
      for (let i = 0; i < p.length; i += 4) if (p[i] > p[i + 2] + 72) red++
      return red
    })
  }
  expect(await redPixels()).toBeGreaterThan(200)
  await button(page, 'Lagon').tap()
  await expect.poll(redPixels).toBeLessThan(80)
  await button(page, 'Un sur deux').click()
  await button(page, 'Mandarine').click()
  await inspect(page)
  await button(page, 'Riviera').tap()
  await button(page, 'Vue éclatée').tap()
  await button(page, 'Garder ma palette').click()
  await expect(page.getByLabel('Lien de la palette')).toHaveValue(/\/couleurs\?style=m575757575757$/)
  await card(page)
  await button(page, 'Fermer le partage').click()
  await expect(button(page, 'Réunir')).toBeVisible()
  await noOverflow(page)
})
test('La vitrine conserve la palette en changeant d’outil et la transmet à l’atelier complet', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#attaches')
  const demo = page.locator('#imagerie')
  await expect(button(page, 'Couleurs')).toHaveAttribute('aria-pressed', 'true')
  await expect(demo.locator('.colour-view canvas')).toBeVisible({ timeout: 15000 })
  await button(page, 'Céramique').tap()
  await button(page, 'Lilas').tap()
  await button(page, 'Un sur deux').tap()
  await button(page, 'Menthe').tap()
  const go = page.getByRole('link', { name: 'Ouvrir l’atelier' })
  await expect(go).toHaveAttribute('href', '/couleurs?style=c4a4a4a4a4a4a')
  await button(page, 'Schéma 3D').tap()
  await expect(page.locator('.oto-scene canvas')).toBeVisible({ timeout: 15000 })
  await button(page, 'Couleurs').tap()
  await expect(go).toHaveAttribute('href', '/couleurs?style=c4a4a4a4a4a4a')
  for (const width of [1440, 1010, 560, 410, 375, 320]) {
    await page.setViewportSize({ width, height: 820 })
    await noOverflow(page)
    await expect(button(page, 'Couleurs')).toBeVisible()
    expect(
      await page.locator('.colour-controls').evaluate((node) => node.scrollWidth - node.clientWidth),
    ).toBeLessThan(3)
    const wrap = await demo.locator('.imaging-switch').evaluate((el) => el.scrollWidth - el.clientWidth)
    expect(wrap).toBeLessThan(3)
  }
  const audit = await new AxeBuilder({ page })
    .include('#imagerie')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect
    .soft(audit.violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]))
    .toEqual([])
  await go.click()
  await expect(button(page, 'Dent 11 · Lilas')).toBeVisible()
  await expect(button(page, 'Céramique')).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('link', { name: 'Fermer l’atelier' }).click()
  await expect(button(page, 'Couleurs')).toHaveAttribute('aria-pressed', 'true')
  expect(errors).toEqual([])
})
test('Au fauteuil, le QR code reste isolé de la présentation et la mise en pause masque toutes les couches', async ({
  page,
  baseURL,
}) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/consultation')
  await button(page, 'Modèle 3D').tap()
  await button(page, 'Atelier des couleurs').tap()
  await expect(page.locator('.colour-view canvas')).toBeVisible({ timeout: 15000 })
  await button(page, 'Disco').tap()
  await button(page, 'Partager').tap()
  await expect(page.getByLabel('Lien de la palette')).toHaveValue(
    baseURL + '/couleurs?style=m012479012479',
  )
  await page.keyboard.press('Escape')
  await expect(page.locator('.colour-share')).toHaveCount(0)
  await expect(button(page, 'Disco')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('.colour-view').press('ArrowRight')
  await button(page, 'Retour à la 3D').tap()
  await expect(button(page, 'Atelier des couleurs')).toBeVisible()
  await button(page, 'Atelier des couleurs').tap()
  await expect(button(page, 'Disco')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Garder ma palette').tap()
  await expect(page.locator('.colour-share img')).toBeVisible()
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    Reflect.deleteProperty(document, 'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page.locator('.colour-share,.colour-overlay')).toHaveCount(0)
  await expect(page.getByText('Présentation en pause')).toBeVisible()
  await button(page, 'Reprendre').tap()
  await expect(button(page, 'Atelier des couleurs')).toBeVisible()
  await noOverflow(page)
  expect(errors).toEqual([])
})
test('Dans le dossier de démonstration, on retrouve la même caméra après l’atelier, sans partager le dossier', async ({
  page,
  baseURL,
}) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  try {
    await page.goto('/demo?module=imagerie')
    await button(page, 'Ouvrir la démo').click()
    await button(page, 'Dent 11').click()
    const before = page.url()
    await button(page, 'Atelier des couleurs').click()
    await expect(page.locator('.colour-view canvas')).toBeVisible({ timeout: 15000 })
    await button(page, 'Céramique').click()
    await button(page, 'Soleil').click()
    await button(page, 'Garder ma palette').click()
    await expect(page.getByLabel('Lien de la palette')).toHaveValue(
      baseURL + '/couleurs?style=c222222222222',
    )
    await expect(page.locator('.colour-share')).not.toContainText('Louise')
    await button(page, 'Fermer le partage').click()
    await page.keyboard.press('Escape')
    await expect(page.locator('.colour-overlay')).toHaveCount(0)
    await expect(page.locator('.model-chip')).toContainText('Incisive centrale')
    await expect(page).toHaveURL(before)
    await button(page, 'Fermer').click()
    await noOverflow(page)
    expect(errors).toEqual([])
  } finally {
    await page.request.post('/api/auth/delete-anonymous-user', {
      data: {},
      headers: { origin: baseURL! },
    })
  }
})
