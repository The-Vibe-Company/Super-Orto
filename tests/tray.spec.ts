import { test, expect, type Page } from '@playwright/test'
import { button, noOverflow } from './fixture'

const cursor = (page: Page) => page.getByRole('slider', { name: 'Position de l’aligneur' })
test('La vitrine montre deux volumes, le curseur suit le clavier et le changement de photo', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const failures: string[] = []
  page.on('pageerror', (e) => failures.push(e.message))
  await page.goto('/#imagerie')
  const demo = page.locator('#imagerie')
  const slider = cursor(page)
  await expect(slider).toHaveValue('0', { timeout: 15000 })
  const canvas = demo.locator('canvas')
  const first = await canvas.screenshot()
  await expect(button(page, 'Aligneur 3D')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Placer l’aligneur').click()
  await expect(slider).toHaveAttribute('aria-valuetext', 'En place')
  expect(Buffer.compare(first, await canvas.screenshot())).not.toBe(0)
  await slider.press('ArrowLeft')
  await expect(slider).toHaveValue('99')
  await slider.press('Home')
  await expect(slider).toHaveAttribute('aria-valuetext', 'Écarté')
  await slider.press('End')
  await expect(slider).toHaveValue('100')
  await button(page, 'Écarter l’aligneur').click()
  await expect(button(page, 'Écarter l’aligneur')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Aligneur 3D').click()
  await expect(slider).toHaveCount(0)
  await button(page, 'Aligneur 3D').click()
  await expect(slider).toHaveValue('0')
  await button(page, 'Photos comparées').click()
  await expect(slider).toHaveCount(0)
  await expect(demo.getByRole('slider')).toHaveValue('50')
  expect(failures).toEqual([])
})

test('Le modèle reste manipulable si le calcul de l’aligneur échoue, puis réessaie à la demande', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const WorkerConstructor = window.Worker
    let blocked = true
    window.Worker = class extends WorkerConstructor {
      constructor(url: URL | string, options?: WorkerOptions) {
        if (blocked && String(url).includes('tray.worker')) {
          blocked = false
          throw new Error('Dessin indisponible')
        }
        super(url, options)
      }
    }
  })
  await page.goto('/#imagerie')
  const error = page.getByText('L’aligneur de démonstration n’a pas pu être chargé.')
  await expect(error).toBeVisible({ timeout: 15000 })
  await expect(button(page, 'Aligneur 3D')).toHaveAttribute('aria-pressed', 'false')
  await button(page, 'Plâtre').click()
  await expect(button(page, 'Plâtre')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Aligneur 3D').click()
  await expect(cursor(page)).toBeVisible()
  await expect(error).toHaveCount(0)
})
test('En consultation sur téléphone, un tracé fige la position de l’aligneur et s’efface à la fermeture', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 644 })
  await page.goto('/consultation')
  await button(page, 'Modèle 3D').click()
  await button(page, 'Aligneur 3D').click()
  await expect(cursor(page)).toHaveValue('0')
  await button(page, 'Placer l’aligneur').click()
  await expect(cursor(page)).toHaveValue('100')
  await cursor(page).press('ArrowLeft')
  await button(page, 'Expliquer sur la vue').click()
  await expect(page.locator('.tray-position')).toHaveAttribute('inert', '')
  await button(page, 'Cercle').click()
  await page.getByRole('img', { name: 'Calque de présentation temporaire' }).press('Enter')
  await expect(page.locator('.explain-lines circle')).toHaveCount(1)
  await button(page, 'Fermer les outils temporaires').click()
  await expect(page.locator('.explain-lines circle')).toHaveCount(0)
  await expect(cursor(page)).toHaveValue('99')
  await expect
    .poll(() => page.locator('.deck-viewport').evaluate((el) => el.scrollHeight - el.clientHeight))
    .toBeLessThanOrEqual(1)
  await button(page, 'Aligneur 3D').click()
  await expect(cursor(page)).toHaveCount(0)
  await noOverflow(page)
})
