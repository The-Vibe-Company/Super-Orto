import { test, expect } from '@playwright/test'
import { connect, removeTestAccount, button, noOverflow } from './fixture'
test('Indicateurs, navigation, bilan PDF et série quotidienne CSV', async ({ baseURL, page }) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.goto('/app/activite')
    await expect(page.locator('.series-plot button')).toHaveCount(30)
    await button(page, 'Encaissements').click()
    await expect(page.locator('.insight-caption').first()).toContainText('1\u202f150,00')
    await button(page, '7 jours').click()
    await expect(page.locator('.series-plot button')).toHaveCount(7)
    for (const [label, ext] of [
      ['Bilan PDF', '.pdf'],
      ['Export CSV', '.csv'],
    ]) {
      const event = page.waitForEvent('download')
      await button(page, label).click()
      expect((await event).suggestedFilename()).toContain(ext)
    }
    await page.setViewportSize({ width: 320, height: 780 })
    await button(page, 'Dates · Période personnalisée').click()
    await button(page, 'Trimestre en cours').click()
    await button(page, 'Appliquer la période').click()
    await expect(page.locator('.insight-caption').first()).toContainText('Par tranches de 7 jours')
    await page.getByLabel('Filtrer par praticien').selectOption({ label: 'Cabinet Exemple' })
    await expect(button(page, 'Bilan PDF')).toHaveCount(0)
    await noOverflow(page)
    await button(page, '7 jours').click()
    await page.locator('.series-plot button').first().click()
    await page.locator('.series-reading a').click()
    await expect(page).toHaveURL(/agenda\?vue=jour&date=/)
  } finally {
    await removeTestAccount(account)
  }
})
