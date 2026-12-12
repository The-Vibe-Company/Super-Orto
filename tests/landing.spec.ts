import { expect, test } from '@playwright/test'
for (const width of [390, 1440]) {
  test('Le planning public est interactif à ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await expect(page.getByRole('heading', { name: /Votre cabinet/ })).toBeVisible()
    await page.locator('#apercu').scrollIntoViewIfNeeded()
    await page.getByRole('button', { name: /Jade Martin/ }).click()
    await page.getByRole('button', { name: 'Signaler l’arrivée' }).click()
    await expect(page.getByRole('heading', { name: 'Salle d’attente' })).toBeVisible()
    await expect(page.getByText('Jade Martin')).toBeVisible()
    await page.getByRole('button', { name: /Jade Martin/ }).click()
    await page.getByRole('button', { name: 'Prendre en charge' }).click()
    await expect(page.getByText('Jade Martin')).toHaveCount(0)
    await page.getByRole('button', { name: 'À faire' }).click()
    await page.getByText('Rappeler la famille Robin').click()
    await expect(page.getByText('Rappeler la famille Robin')).toHaveClass(/done/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  })
}
