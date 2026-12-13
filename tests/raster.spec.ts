import { test, expect, type Page, type Locator } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { button, noOverflow } from './fixture'
import { parseStl } from '../shared/stl'
test.use({ hasTouch: true })
async function disableGPU(page: Page) {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (name: string, ...args: unknown[]) {
        return name === 'webgl2' ? null : Reflect.apply(get, this, [name, ...args])
      },
    })
  })
}
async function pixels(view: Locator) {
  await expect(view).toHaveAttribute('data-frame', 'still', { timeout: 15000 })
  const bytes = await view.evaluate((c: HTMLCanvasElement) => {
    const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
    let visible = 0,
      blue = 0,
      red = 0,
      total = 0
    for (let i = 0; i < data.length; i += 4) {
      if (!data[i + 3]) continue
      visible++
      if (data[i + 2] > data[i] + 40) blue++
      if (data[i] > data[i + 1] + 40) red++
      total += data[i] + data[i + 1] + data[i + 2]
    }
    return { visible, blue, red, total }
  })
  expect(bytes.visible).toBeGreaterThan(1200)
  return bytes
}
test('Sans WebGL les deux volumes se tournent, se séparent et changent d’aspect au toucher et au clavier', async ({
  page,
}) => {
  const failures: string[] = []
  page.on('pageerror', (e) => failures.push(e.message))
  await disableGPU(page)
  await page.setViewportSize({ width: 375, height: 844 })
  await page.goto('/#imagerie')
  const view = page.locator('.model-render canvas')
  const amount = page.getByRole('slider', { name: 'Position de l’aligneur' })
  await expect(amount).toHaveValue('0', { timeout: 15000 })
  await expect(view).toHaveAttribute('data-engine', 'canvas')
  const apart = await pixels(view)
  expect(apart.red).toBeGreaterThan(1000)
  expect(apart.blue).toBeGreaterThan(1000)
  await amount.press('End')
  await expect(amount).toHaveValue('100')
  await expect.poll(async () => (await pixels(view)).visible).toBeLessThan(apart.visible)
  await button(page, 'Face').tap()
  const front = await pixels(view)
  await button(page, 'Profil').tap()
  await expect.poll(async () => (await pixels(view)).total).not.toBe(front.total)
  await button(page, 'Aligneur 3D').tap()
  await button(page, '3/4').tap()
  const colour = await pixels(view)
  expect(colour.red).toBeGreaterThan(1000)
  expect(colour.blue).toBeLessThan(80)
  await button(page, 'Plâtre').tap()
  await expect.poll(async () => (await pixels(view)).red).toBe(0)
  await button(page, 'Maillage').tap()
  await expect.poll(async () => (await pixels(view)).blue).toBeGreaterThan(1000)
  await button(page, 'Rotation').click()
  await expect(view).toHaveAttribute('data-frame', 'draft')
  await button(page, 'Pause').click()
  await expect(view).toHaveAttribute('data-frame', 'still')
  await noOverflow(page)
  expect(failures).toEqual([])
})

test('Couper la carte graphique pendant l’explication conserve l’angle, le zoom et la position de l’aligneur', async ({
  page,
}) => {
  const failures: string[] = []
  page.on('pageerror', (e) => failures.push(e.message))
  await page.goto('/consultation')
  await button(page, 'Modèle 3D').click()
  await button(page, 'Aligneur 3D').click()
  const amount = page.getByRole('slider', { name: 'Position de l’aligneur' })
  await amount.press('End')
  await amount.press('ArrowLeft')
  await button(page, 'Profil').click()
  await button(page, 'Zoom avant 3D').click()
  const view = page.locator('.model-render canvas')
  await expect(view).toHaveAttribute('data-engine', 'webgl')
  const before = await view.screenshot()
  await view.evaluate((el: HTMLCanvasElement) => {
    const ext = el.getContext('webgl2')?.getExtension('WEBGL_lose_context')
    if (ext) ext.loseContext()
    else el.dispatchEvent(new Event('webglcontextlost'))
  })
  await expect(view).toHaveAttribute('data-engine', 'canvas')
  await expect(amount).toHaveValue('99')
  await expect(button(page, 'Aligneur 3D')).toHaveAttribute('aria-pressed', 'true')
  await pixels(view)
  const after = await view.screenshot()
  const silhouette = async (png: Buffer) => {
    const values = await sharp(png).resize(180, 120).removeAlpha().raw().toBuffer()
    return Array.from({ length: 180 * 120 }, (_, i) => values[i * 3] > values[i * 3 + 1] + 35)
  }
  const a = await silhouette(before),
    b = await silhouette(after)
  const intersection = a.filter((v, i) => v && b[i]).length
  expect(intersection).toBeGreaterThan(80)
  expect(intersection / a.filter((v, i) => v || b[i]).length).toBeGreaterThan(0.78)
  await button(page, 'Expliquer sur la vue').click()
  await button(page, 'Cercle').click()
  await page.getByRole('img', { name: 'Calque de présentation temporaire' }).press('Enter')
  await expect(page.locator('.explain-lines circle')).toHaveCount(1)
  await button(page, 'Fermer les outils temporaires').click()
  const newView = await pixels(view)
  const box = (await view.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.36, box.y + box.height * 0.52)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.59, { steps: 5 })
  await page.mouse.up()
  await expect.poll(async () => (await pixels(view)).visible).not.toBe(newView.visible)
  expect(failures).toEqual([])
})

async function capture(page: Page, label: string) {
  const download = page.waitForEvent('download')
  await button(page, label).click()
  return readFile(await (await download).path())
}
test('Le dossier sans WebGL conserve la sélection, la comparaison, les exports et le rechargement du STL', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(60000)
  const failures: string[] = []
  page.on('pageerror', (e) => failures.push(e.message))
  await disableGPU(page)
  try {
    await page.goto('/demo?module=imagerie')
    await button(page, 'Ouvrir la démo').click()
    await button(page, 'Dent 11').click()
    await expect(page.locator('.model-chip')).toContainText('Incisive centrale')
    await button(page, 'Face').click()
    const canvas = page.locator('.model-render canvas')
    await expect.poll(async () => (await pixels(canvas)).blue).toBeGreaterThan(200)
    const photo = await capture(page, 'Exporter la vue 3D en PNG')
    expect((await sharp(photo).metadata()).width).toBeGreaterThan(300)
    const buffer = await capture(page, 'Télécharger l’exemple STL')
    expect(parseStl(buffer).length).toBeGreaterThan(100000)
    await button(page, 'Comparer deux vues d’exemple').click()
    await expect(page.locator('.pair-scene canvas[data-engine=canvas]')).toHaveCount(2)
    await button(page, 'Superposer').click()
    const bar = page.getByRole('slider', { name: 'Position de la séparation 3D' })
    await bar.press('Home')
    await bar.press('End')
    await button(page, 'Réinitialiser la comparaison 3D').click()
    const pair = await capture(page, 'Exporter la comparaison 3D en PNG')
    const img = sharp(pair)
    expect(await img.metadata()).toMatchObject({ width: 2000, height: 1200 })
    for (const left of [95, 1095]) {
      const data = await img
        .clone()
        .extract({ left, top: 250, width: 790, height: 770 })
        .removeAlpha()
        .raw()
        .toBuffer()
      expect(data.filter((n) => n < 170).length).toBeGreaterThan(3000)
    }
    await button(page, 'Fermer').click()
    await button(page, 'Ajouter').click()
    await page
      .getByLabel('Fichiers à ajouter')
      .setInputFiles({ name: 'Arcade démo.stl', mimeType: 'model/stl', buffer })
    await button(page, 'Ajouter au dossier').click()
    await page.locator('.doc-stl').click()
    await expect(page.locator('.model-chip')).toHaveText('Modèle STL')
    await pixels(canvas)
    await expect(button(page, 'Aligneur 3D')).toHaveCount(0)
    await button(page, 'Fermer').click()
    expect(failures).toEqual([])
  } finally {
    await page.request.post('/api/auth/delete-anonymous-user', {
      data: {},
      headers: { origin: baseURL! },
    })
  }
})
