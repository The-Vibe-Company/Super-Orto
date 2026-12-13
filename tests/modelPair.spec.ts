import { test, expect, type Locator, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { button, connect, removeTestAccount, noOverflow } from './fixture'

function sample(x: number) {
  const vertices = [
    [x - 20, -18, 0],
    [x + 10, 5, 0],
    [x - 8, 20, 0],
    [x + 16, 3, 18],
  ]
  const faces = [
    [1, 0, 2],
    [2, 0, 3],
    [0, 1, 3],
    [1, 2, 3],
  ]
  return Buffer.from(
    [
      'solid test',
      ...faces.map((face) =>
        [
          'facet normal 0 0 0',
          'outer loop',
          ...face.map((i) => 'vertex ' + vertices[i].join(' ')),
          'endloop',
          'endfacet',
        ].join('\n'),
      ),
      'endsolid test',
    ].join('\n'),
  )
}
const slider = (page: Page) => page.getByRole('slider', { name: 'Position de la séparation 3D' })
const panel = (page: Page, letter: string) => page.locator('.pair-scene.model-' + letter + ' canvas')
async function display(canvas: Locator) {
  // The A/B badges become buttons when the views are independent.
  const source = sharp(await canvas.screenshot())
  const { width, height } = await source.metadata()
  return source
    .extract({ left: 42, top: 62, width: width - 84, height: height - 78 })
    .removeAlpha()
    .raw()
    .toBuffer()
}
async function download(page: Page) {
  const next = page.waitForEvent('download')
  await button(page, 'Exporter la comparaison 3D en PNG').click()
  const file = await next
  expect(file.suggestedFilename()).toBe('super-orto-comparaison-3d.png')
  const image = sharp(await readFile(await file.path()))
  expect(await image.metadata()).toMatchObject({ width: 2000, height: 1200, format: 'png' })
  // Both panels contain a drawing, beyond the light background of the plate.
  for (const left of [95, 1095]) {
    const pixels = await image
      .clone()
      .extract({ left, top: 250, width: 790, height: 770 })
      .removeAlpha()
      .raw()
      .toBuffer()
    expect(pixels.filter((n) => n < 170).length).toBeGreaterThan(3000)
  }
}
test('Deux fichiers STL suivent le même angle, les vues se délient et le repère des fichiers est facultatif', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!)
  const { root, api } = account
  const failures: string[] = []
  page.on('pageerror', (e) => failures.push(e.message))
  try {
    const patient = await (
      await api.post(root + '/patients', { data: { firstName: 'Deux', lastName: 'Maquettes' } })
    ).json()
    const files = root + '/patients/' + patient.id + '/files'
    const ids: string[] = []
    for (const [i, title] of ['Première empreinte', 'Deuxième maquette', 'Dernier exemple'].entries()) {
      const response = await api.post(files, {
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-File-Info': encodeURIComponent(
            JSON.stringify({ title, category: 'Modèle', date: '2026-03-0' + (i + 1) }),
          ),
        },
        data: sample(i * 25),
      })
      expect(response.status()).toBe(201)
      ids.push((await response.json()).id)
    }
    await page.setViewportSize({ width: 1440, height: 960 })
    await page.goto('/app/patients/' + patient.id + '?onglet=documents')
    await button(page, 'Comparer en 3D').click()
    const A = page.getByRole('combobox', { name: 'Modèle A' }),
      B = page.getByRole('combobox', { name: 'Modèle B' })
    await expect(A).toHaveValue(ids[1])
    await expect(B).toHaveValue(ids[2])
    await expect(B.locator('option:disabled')).toHaveAttribute('value', ids[1])
    const left = panel(page, 'A'),
      right = panel(page, 'B')
    await expect(button(page, 'Lier les vues')).toHaveAttribute('aria-pressed', 'true')
    const initial = await display(right)
    const bounds = (await left.boundingBox())!
    await page.mouse.move(bounds.x + 170, bounds.y + 130)
    await page.mouse.down()
    await page.mouse.move(bounds.x + 289, bounds.y + 80, { steps: 5 })
    await page.mouse.up()
    const rotated = await display(right)
    expect(initial.equals(rotated)).toBe(false)
    await button(page, 'Lier les vues').click()
    await button(page, 'Agir sur le modèle A').click()
    const active = await display(left)
    await button(page, 'Profil').click()
    expect(active.equals(await display(left))).toBe(false)
    expect(rotated.equals(await display(right))).toBe(true)
    await button(page, 'Lier les vues').click()
    expect(rotated.equals(await display(right))).toBe(false)
    await button(page, 'Réinitialiser la comparaison 3D').click()
    await download(page)
    const reset = await display(left)
    await page.getByLabel('Repère d’origine commun').check()
    await expect(page.getByText(/sans recalage automatique/)).toBeVisible()
    expect(reset.equals(await display(left))).toBe(false)
    await A.selectOption(ids[0])
    await expect(button(page, 'Plâtre')).toBeVisible()
    await expect(A).toHaveValue(ids[0])
    await expect(B).toHaveValue(ids[2])
    await button(page, 'Plâtre').click()
    await button(page, 'Superposer').click()
    const bar = slider(page)
    await bar.press('PageDown')
    await expect(bar).toHaveAttribute('aria-valuenow', '40')
    await button(page, 'Inverser les deux modèles').click()
    await expect(page.locator('.pair-mark').first()).toHaveText('B')
    await expect(page.getByLabel('Repère d’origine commun')).toBeChecked()
    const deleted = await api.delete(files + '/' + ids[0], { data: { version: 1 } })
    expect(deleted.ok()).toBe(true)
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await expect(page.getByText(/modèle sélectionné n’est plus disponible/)).toBeVisible({
      timeout: 9000,
    })
    await expect(page.locator('.pair-scene canvas')).toHaveCount(0)
    await button(page, 'Fermer').click()
    expect(failures).toEqual([])
  } finally {
    await removeTestAccount(account)
  }
})

test('Comparaison d’exemple sur mobile, volet manipulable, capture et fermeture sans fichier', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!)
  const calls: string[] = []
  page.on('request', (req) => {
    if (req.url().includes('/original')) calls.push(req.method())
  })
  try {
    const patient = await (
      await account.api.post(account.root + '/patients', {
        data: { firstName: 'Dossier', lastName: 'Vide' },
      })
    ).json()
    await page.setViewportSize({ width: 320, height: 644 })
    await page.goto('/app/patients/' + patient.id + '?onglet=documents&vue=3d')
    await expect(button(page, 'Comparer en 3D')).toHaveCount(0)
    await button(page, 'Comparer deux vues d’exemple').click()
    const bar = slider(page)
    await expect(bar).toHaveAttribute('aria-valuenow', '50')
    const box = (await bar.boundingBox())!
    await page.mouse.move(box.x + 22, box.y + 55)
    await page.mouse.down()
    await page.mouse.move(box.x + 80, box.y + 55, { steps: 4 })
    await page.mouse.up()
    expect(Number(await bar.getAttribute('aria-valuenow'))).toBeGreaterThan(65)
    await bar.press('End')
    await expect(bar).toHaveAttribute('aria-valuenow', '100')
    await button(page, 'Réinitialiser la comparaison 3D').click()
    await expect(bar).toHaveAttribute('aria-valuenow', '50')
    await download(page)
    const audit = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(audit.violations.map((v) => [v.id, v.nodes[0].target])).toEqual([])
    for (const viewport of [
      { width: 320, height: 644 },
      { width: 390, height: 844 },
      { width: 844, height: 390 },
      { width: 734, height: 950 },
      { width: 1280, height: 720 },
    ]) {
      await page.setViewportSize(viewport)
      await noOverflow(page)
      await expect
        .poll(() => page.locator('dialog .modal-body').evaluate((el) => el.scrollWidth - el.clientWidth))
        .toBeLessThanOrEqual(1)
      await expect(panel(page, 'A')).toBeVisible()
    }
    await button(page, 'Revenir à l’arcade').click()
    await expect(page.locator('.pair-stage')).toHaveCount(0)
    await expect(button(page, 'Rotation')).toBeVisible()
    await button(page, 'Fermer').click()
    expect(calls).toEqual([])
  } finally {
    await removeTestAccount(account)
  }
})
