import { test, expect } from '@playwright/test'
import { connect, removeTestAccount, button, noOverflow } from './fixture'
import { today, now } from '../shared/dates'
test('Liste de vérification journalière partagée, historique et raccourci', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.goto('/app')
    await page.locator('.routine-entry').click()
    await expect(page.getByRole('dialog').getByRole('checkbox')).toHaveCount(9)
    const first = page.getByRole('dialog').getByRole('checkbox').first()
    await first.click()
    await expect(first).toHaveAttribute('aria-checked', 'true')
    await expect(first).toContainText('Cabinet Exemple')
    const stale = await account.api.patch(account.root + '/routine', {
      data: { version: 1, day: today(), key: 'o1', previous: null, done: true },
    })
    expect(stale.status()).toBe(409)
    await button(page, 'Personnaliser les listes').click()
    await button(page, 'Ajouter une étape').first().click()
    await page.getByLabel('Ouverture · Étape 5').fill('Préparer la salle de consultation')
    await button(page, 'Enregistrer les listes').click()
    await expect(page.getByRole('dialog').getByRole('checkbox')).toHaveCount(10)
    await expect(first).toBeChecked()
    await page.setViewportSize({ width: 360, height: 800 })
    await noOverflow(page)
    await page.getByLabel('Date des vérifications').fill(now().minus({ days: 1 }).toISODate()!)
    await expect(page.getByText('Aucune vérification enregistrée ce jour-là.')).toBeVisible()
    await button(page, 'Aujourd’hui').click()
    await page.getByRole('link', { name: /Lots à surveiller/ }).click()
    await expect(page).toHaveURL(/stock\?vue=low/)
    await expect(page.locator('.supply-row')).toHaveCount(2)
    await page.goto('/app')
    await expect(page.locator('.routine-entry')).toContainText('1 / 10')
    await page.locator('.routine-entry').click()
    await expect(
      page.getByRole('dialog').getByRole('checkbox', { name: /Préparer la salle/ }),
    ).not.toBeChecked()
    await first.click()
    await expect(first).not.toBeChecked()
  } finally {
    await removeTestAccount(account)
  }
})
