import { test, expect, type Page } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { readFile } from 'node:fs/promises'
import { AxeBuilder } from '@axe-core/playwright'
import { button, noOverflow } from './fixture'
import { finishes, materials } from '../shared/crystal'
import { invitationPath } from '../shared/invitation'
const studio = (p: Page) => p.locator('.oc-studio')
const panel = (p: Page) => p.locator('.oc-water')
const live = async (p: Page) =>
  expect(studio(p)).toHaveAttribute('data-state', 'live', { timeout: 14000 })
const check = (page: Page) => {
  const problems: string[] = []
  page.on('pageerror', (err) => problems.push(err.message))
  page.on('request', (req) => {
    const url = new URL(req.url())
    if (url.pathname.startsWith('/api/') || url.pathname.includes('/rdv/')) problems.push(url.pathname)
  })
  return problems
}
async function audit(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect
    .soft(
      result.violations.map((v) => [v.id, v.nodes.slice(0, 2).map((n) => [n.target, n.failureSummary])]),
    )
    .toEqual([])
}
test('Carte · la sculpture suit le visiteur. Une fois retournée la carte ne partage que la démo.', async ({
  page,
  baseURL,
}, info) => {
  test.setTimeout(52000)
  await page.setViewportSize({ width: 1440, height: 910 })
  await page.goto('/?sculpture=nebuleuse.60.10.-6')
  await expect(page.locator('.prism-shape canvas')).toHaveAttribute('data-opening', '60', {
    timeout: 13000,
  })
  const problems = check(page)
  const open = page.getByRole('link', { name: 'Ouvrir la carte 3D' })
  await expect(open).toHaveAttribute('href', '/carte?matiere=nebuleuse')
  await open.click()
  await live(page)
  await expect(button(page, 'Nébuleuse')).toHaveAttribute('aria-pressed', 'true')
  await audit(page)
  await button(page, 'Retourner').click()
  await expect(panel(page)).toHaveAttribute('data-face', 'verso')
  await expect(page).toHaveURL(baseURL + '/carte?matiere=nebuleuse&face=dos')
  await page.screenshot({ path: info.outputPath('carte-verso.png') })
  await button(page, 'Agrandir le QR code').click()
  await expect(page.getByRole('link', { name: 'Ouvrir la démo' })).toHaveAttribute(
    'href',
    baseURL + '/demo',
  )
  await audit(page)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button(page, 'Recto').click()
  await button(page, 'Empreinte').click()
  await expect(button(page, 'Télécharger')).toBeEnabled()
  await button(page, 'Revenir à l’accueil').click()
  const tooth = page.locator('.prism-shape canvas')
  await expect(tooth).toHaveAttribute('data-opening', '60', { timeout: 14000 })
  await expect(button(page, 'Empreinte')).toHaveAttribute('aria-pressed', 'true')
  await expect(tooth).toHaveAttribute('aria-valuenow', '10')
  expect(problems).toEqual([])
})

test('Carte · geste, clavier, résolution mobile et retour en 2D après perte du contexte', async ({
  page,
}, info) => {
  const problems = check(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/carte')
  await live(page)
  await expect(button(page, 'Animer la carte')).toBeVisible()
  const face = page.locator('.oc-turn')
  const rect = (await face.boundingBox())!
  const y = rect.y + rect.height * 0.5
  await page.mouse.move(rect.x + rect.width * 0.19, y)
  await page.mouse.down()
  await page.mouse.move(rect.x + rect.width * 0.83, y - 8, { steps: 5 })
  await page.mouse.up()
  await expect(panel(page)).toHaveAttribute('data-face', 'verso')
  await expect(studio(page)).toHaveAttribute('data-face', 'verso')
  await page.keyboard.press('ArrowLeft')
  await expect(button(page, 'Nébuleuse')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Télécharger')).toBeEnabled()
  await page.keyboard.press('ArrowDown')
  await expect(panel(page)).toHaveAttribute('data-face', 'recto', { timeout: 10000 })
  await face.press('Space')
  await expect(panel(page)).toHaveAttribute('data-face', 'verso')
  await page.setViewportSize({ width: 320, height: 568 })
  await noOverflow(page)
  await audit(page)
  await panel(page).evaluate((c) => c.dispatchEvent(new Event('webglcontextlost')))
  await expect(studio(page)).toHaveAttribute('data-state', 'still')
  await expect(face.locator('canvas')).toBeVisible()
  await page.screenshot({ path: info.outputPath('carte-poche.png') })
  await face.click()
  await button(page, 'Matière précédente').click()
  await expect(button(page, 'Empreinte')).toHaveAttribute('aria-pressed', 'true')
  await page.setViewportSize({ width: 680, height: 365 })
  await noOverflow(page)
  await button(page, 'Retourner').click()
  await button(page, 'Agrandir le QR code').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(problems).toEqual([])
})
test('Carte · image HD, une planche à plier et une planche recto verso, même sans WebGL', async ({
  page,
  baseURL,
}, info) => {
  test.setTimeout(46000)
  const problems = check(page)
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', { value: { saveData: true } })
    Object.defineProperty(navigator, 'clipboard', { value: undefined })
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/carte?matiere=nacre&source=confidentiel&lien=externe')
  await expect(studio(page)).toHaveAttribute('data-state', 'economy')
  await button(page, 'Copier le lien de la carte').click()
  await expect(page.getByLabel('Lien à copier')).toHaveValue(baseURL + '/carte?matiere=nacre')
  await button(page, 'Fermer le lien').click()
  await button(page, 'Télécharger').click()
  await audit(page)
  for (const [i, format] of (await page.locator('.oc-formats button').all()).entries()) {
    const [file] = await Promise.all([page.waitForEvent('download'), format.click()])
    const path = info.outputPath(file.suggestedFilename())
    expect(file.suggestedFilename()).toContain('carte-nacre')
    await file.saveAs(path)
    const bytes = await readFile(path)
    expect(bytes.byteLength).toBeLessThan(5 * 1024 * 1024)
    if (!i) {
      expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1419, 1842])
      continue
    }
    const doc = await PDFDocument.load(bytes)
    expect(doc.getPageCount()).toBe(i)
    for (const p of doc.getPages()) {
      expect((p.getWidth() * 25.4) / 72).toBeCloseTo(210, 1)
      expect((p.getHeight() * 25.4) / 72).toBeCloseTo(297, 1)
    }
  }
  await button(page, 'Fermer les formats').click()
  await button(page, 'Activer la 3D').click()
  await live(page)
  expect(problems).toEqual([])
})

test('Carte · seuls les quatre rectos illustrent les liens publics', async ({ request }) => {
  for (const [i, edition] of finishes.entries()) {
    const page = await request.get(invitationPath(edition, true) + '&cabinet=confidentiel')
    const html = await page.text()
    const file = '/cartes/' + edition + '.jpg'
    if (!html.includes('/@vite/client')) {
      expect(html).toContain('La carte ' + materials[i])
      expect(html).toContain(file)
      expect(html).not.toContain('confidentiel')
    }
    expect((await request.head(file)).headers()['content-type']).toContain('image/jpeg')
  }
})
