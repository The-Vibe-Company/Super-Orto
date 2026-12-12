import { expect, test } from '@playwright/test'
for (const width of [390, 1440]) {
  test('Le planning public est interactif à ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await expect(page.getByRole('heading', { name: /Votre cabinet/ })).toBeVisible()
    const preview = page.locator('#apercu')
    await preview.scrollIntoViewIfNeeded()
    await preview.getByRole('button', { name: /Jade Martin/ }).click()
    await preview.getByRole('button', { name: 'Signaler l’arrivée' }).click()
    await expect(page.getByRole('heading', { name: 'Salle d’attente' })).toBeVisible()
    await expect(preview.getByText('Jade Martin')).toBeVisible()
    await preview.getByRole('button', { name: /Jade Martin/ }).click()
    await preview.getByRole('button', { name: 'Prendre en charge' }).click()
    await expect(preview.getByText('Jade Martin')).toHaveCount(0)
    await preview.getByRole('button', { name: 'À faire' }).click()
    await preview.getByText('Rappeler la famille Robin').click()
    await expect(preview.getByText('Rappeler la famille Robin')).toHaveClass(/done/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  })
}

for (const width of [360, 1280]) {
  test('Visite guidée et suivi des aligneurs à ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 820 })
    await page.goto('/')
    await page.getByRole('button', { name: /Suivi des aligneurs/ }).click()
    await page.getByRole('button', { name: 'Aligneur suivant' }).click()
    await expect(page.getByText('Étape 9 sur 14')).toBeVisible()
    await page.keyboard.press('Escape')
    await page
      .getByRole('link', { name: 'Visite guidée' })
      .isVisible()
      .then(async (shown) => {
        if (!shown) await page.getByRole('button', { name: 'Ouvrir le menu' }).click()
      })
    await page.getByRole('link', { name: 'Visite guidée' }).click()
    await page.getByRole('button', { name: 'Signaler son arrivée' }).click()
    await expect(page.locator('.scene-widget').getByText('En salle d’attente')).toBeVisible()
    await page.getByRole('button', { name: /Au fauteuil/ }).click()
    await page.getByRole('button', { name: 'Aligneur précédent' }).click()
    await expect(page.getByText('Étape 8 sur 14')).toBeVisible()
    await page.getByRole('button', { name: /Avant de partir/ }).click()
    await page.locator('.scene-widget').getByText('Rappeler la famille Robin').click()
    await expect(page.getByText('2 / 3', { exact: true })).toBeVisible()
    await page
      .locator('.demo-search')
      .getByRole('button', { name: /Jade Martin/ })
      .click()
    await expect(page.getByText('Camille Martin')).toBeVisible()
  })
}

for (const width of [375, 1440]) {
  test('Le visiteur explore la 3D et les photos à ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 840 })
    await page.goto('/#imagerie')
    const demo = page.locator('#imagerie')
    await expect(demo.getByRole('button', { name: 'Rotation' })).toBeInViewport({ timeout: 15000 })
    await demo.getByRole('button', { name: 'Rotation' }).click()
    await expect(demo.getByRole('button', { name: 'Pause' })).toBeVisible()
    await demo.getByRole('button', { name: 'Profil' }).click()
    await demo.getByRole('button', { name: 'Maillage' }).click()
    await demo.getByRole('button', { name: 'Photos comparées' }).click()
    await demo.getByRole('slider').press('Home')
    await expect(demo.getByRole('slider')).toHaveValue('0')
    await demo.getByRole('button', { name: 'Côte à côte' }).click()
    await expect(demo.getByRole('img', { name: 'Avec aligneur' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  })
}
