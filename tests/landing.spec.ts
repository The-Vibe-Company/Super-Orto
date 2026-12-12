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
    await expect(page.getByText('En salle d’attente')).toBeVisible()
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
