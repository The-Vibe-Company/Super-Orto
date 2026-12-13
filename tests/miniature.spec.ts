import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { button, noOverflow } from './fixture'
import { miniatureLinks } from '../src/maquette/miniature'

async function audit(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect
    .soft(
      result.violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary])]),
    )
    .toEqual([])
}
function checkCalls(page: Page) {
  const unexpected: string[] = []
  page.on('request', (req) => {
    const url = new URL(req.url())
    if (url.pathname.startsWith('/api/') || /\.(glb|usdz)$/.test(url.pathname))
      unexpected.push(url.pathname)
  })
  page.on('pageerror', (err) => unexpected.push(err.message))
  return unexpected
}
test('Miniature · de la vitrine à la maquette de nuit, cotes projetées, QR code et retour', async ({
  page,
  baseURL,
}, info) => {
  const unexpected = checkCalls(page)
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await page.setViewportSize({ width: 1440, height: 940 })
  await page.goto('/#pavillon')
  const tour = page.locator('.pv-landing')
  await tour.getByRole('button', { name: 'Soir', exact: true }).click()
  const link = tour.getByRole('link', { name: 'Poser la maquette sur mon bureau' })
  await expect(link).toHaveAttribute('href', '/miniature?heure=soir')
  await link.click()
  await expect(page).toHaveURL(baseURL + '/miniature?heure=soir')
  await expect(button(page, 'Soir')).toHaveAttribute('aria-pressed', 'true')
  const scene = page.locator('.mn-studio')
  await expect(scene).toHaveAttribute('data-state', 'live', { timeout: 14000 })
  const model = page.getByRole('slider', { name: 'Rotation de la maquette' })
  const dimension = scene.locator('.mn-dim path').first()
  const start = await dimension.getAttribute('d')
  await model.press('ArrowRight')
  await expect(dimension).not.toHaveAttribute('d', start!)
  await model.press('End')
  await expect(model).toHaveAttribute('aria-valuenow', '89')
  await expect(scene.getByText('27,1 cm', { exact: true })).toBeInViewport({ ratio: 0.97 })
  await button(page, 'Recentrer la maquette').click()
  await expect(dimension).toHaveAttribute('d', start!)
  await button(page, 'Mesures').click()
  await expect(scene.locator('.mn-dim').first()).toHaveCSS('opacity', '0')
  await button(page, 'Mesures').click()
  await button(page, 'Copier le lien de la maquette').click()
  await expect(page.getByRole('textbox', { name: 'Lien de la maquette' })).toHaveValue(
    baseURL + '/miniature?heure=soir',
  )
  await page.keyboard.press('Escape')
  const qr = button(page, 'Agrandir le QR code de la maquette')
  await qr.focus()
  await qr.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'La maquette sur votre téléphone' })
  await expect(dialog).toBeVisible()
  await dialog.locator('img').screenshot({ path: info.outputPath('maquette-soir.png') })
  await audit(page)
  await page.keyboard.press('Escape')
  await expect(qr).toBeFocused()
  await audit(page)
  const previous = await qr.locator('img').getAttribute('src')
  await button(page, 'Jour').click()
  await expect(page).toHaveURL(baseURL + '/miniature')
  await expect(qr.locator('img')).not.toHaveAttribute('src', previous!)
  await qr.locator('img').screenshot({ path: info.outputPath('maquette-jour.png') })
  await noOverflow(page)
  await audit(page)
  await page.getByRole('link', { name: 'Revenir à la visite du cabinet' }).click()
  await expect(page).toHaveURL(baseURL + '/#pavillon')
  expect(unexpected).toEqual([])
})

for (const device of ['Apple', 'Android', 'iOS sans Aperçu rapide']) {
  test(
    'Miniature · liens ' + device + ', gestes et repli en image sur petit écran',
    async ({ page, baseURL }) => {
      const unexpected = checkCalls(page)
      await page.addInitScript((device) => {
        Object.defineProperty(navigator, 'userAgent', {
          value: device === 'Android' ? 'Mozilla/5.0 (Linux; Android)' : 'Mozilla/5.0 (iPhone)',
        })
        const supports = DOMTokenList.prototype.supports
        DOMTokenList.prototype.supports = function (token) {
          if (token === 'ar') return device === 'Apple'
          return supports.call(this, token)
        }
        const get = HTMLCanvasElement.prototype.getContext
        Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
          value: function (type: string, ...args: unknown[]) {
            return type.startsWith('webgl') ? null : Reflect.apply(get, this, [type, ...args])
          },
        })
      }, device)
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto('/miniature?heure=soir&texte=confidentiel#essai')
      const scene = page.locator('.mn-studio')
      await expect(scene).toHaveAttribute('data-state', 'still')
      await expect(scene.locator('.mn-art img')).toHaveAttribute('src', '/pavillon/plan-soir.webp')
      const action = page.locator('.mn-show')
      const links = miniatureLinks(baseURL!, true)
      if (device === 'Apple') {
        await expect(action).toHaveAttribute('rel', 'ar')
        await expect(action.locator(':scope > *')).toHaveCount(1)
        await expect(action.locator(':scope > img')).toBeVisible()
      } else await expect(page.locator('[rel=ar]')).toHaveCount(0)
      await expect(action).toHaveAttribute('href', device === 'Android' ? links.android : links.usdz)
      await expect(page.locator('[download][href$=".glb"]')).toHaveAttribute('href', links.glb)
      await expect(page.locator('[download][href$=".usdz"]')).toHaveAttribute('href', links.usdz)
      await audit(page)
      await button(page, 'Jour').click()
      await expect(action).toHaveAttribute(
        'href',
        device === 'Android' ? miniatureLinks(baseURL!, false).android : '/maquette/azur-jour.usdz',
      )
      for (const [width, height] of [
        [320, 568],
        [360, 740],
        [390, 844],
        [640, 1024],
        [667, 375],
        [844, 390],
        [980, 412],
      ]) {
        await page.setViewportSize({ width, height })
        await page.evaluate(() => document.fonts.ready)
        await noOverflow(page)
        await expect(action).toBeInViewport({ ratio: 0.98 })
        for (const text of ['27,1 cm', '36 cm'])
          await expect(scene.getByText(text, { exact: true })).toBeInViewport({ ratio: 0.96 })
      }
      if (device === 'Android') {
        await page.goto('/miniature?heure=soir&apercu=1')
        await expect(page.getByText(/La visionneuse ne s’est pas ouverte/)).toBeVisible()
        await expect(action).toHaveCount(0)
      }
      expect(unexpected).toEqual([])
    },
  )
}

test('Miniature · le mode économe et une perte du contexte gardent le modèle et la pièce de retour', async ({
  page,
}) => {
  const unexpected = checkCalls(page)
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'connection', { value: { saveData: true } }),
  )
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/cabinet-3d?piece=soins')
  await page.getByRole('link', { name: 'Poser la maquette sur mon bureau' }).click()
  const scene = page.locator('.mn-studio')
  await expect(scene).toHaveAttribute('data-state', 'economy')
  await page.getByRole('button', { name: /Activer la 3D/ }).click()
  await expect(scene).toHaveAttribute('data-state', 'live', { timeout: 14000 })
  await button(page, 'Soir').click()
  await scene.locator('canvas').evaluate((canvas) => canvas.dispatchEvent(new Event('webglcontextlost')))
  await expect(scene).toHaveAttribute('data-state', 'still')
  await expect(scene.locator('.mn-art img')).toHaveAttribute('src', '/pavillon/plan-soir.webp')
  await page.getByRole('link', { name: 'Revenir à la visite du cabinet' }).click()
  await expect(page.locator('.pavilion')).toHaveAttribute('data-place', 'soins')
  await expect(page.locator('.pavilion')).toHaveAttribute('data-mode', 'soir')
  expect(unexpected).toEqual([])
})
test('Miniature · les quatre modèles sont servis comme objets 3D sans redirection', async ({
  request,
}) => {
  for (const light of ['jour', 'soir']) {
    for (const [suffix, mime] of [
      ['glb', 'model/gltf-binary'],
      ['usdz', 'model/vnd.usdz+zip'],
    ]) {
      const head = await request.head('/maquette/azur-' + light + '.' + suffix, { maxRedirects: 0 })
      expect(head.status()).toBe(200)
      expect(head.headers()['content-type']).toContain(mime)
      expect(Number(head.headers()['content-length'])).toBeGreaterThan(1000000)
      expect(Number(head.headers()['content-length'])).toBeLessThan(9_000_000)
    }
  }
})
