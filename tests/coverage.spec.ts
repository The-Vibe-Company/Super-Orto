import { expect, test } from '@playwright/test'
import { connect, button, removeTestAccount, noOverflow } from './fixture'
import { now, formatDay } from '../shared/dates'
test('Suivi d’accord sans envoi et rappel administratif', async ({ baseURL, page }) => {
  const account = await connect(page, baseURL!)
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    await account.api.post(account.root + '/patients', {
      data: { firstName: 'Ari', lastName: 'Exemple' },
    })
    await page.goto('/app/accords')
    await button(page, 'Suivre une demande').click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Ari Exemple/ })
      .click()
    await page.getByLabel('Période ou libellé').fill('Période fictive')
    await page.getByLabel('État du suivi').selectOption('sent')
    await page.locator('#coverage-form input[name=sent]').fill(now().minus({ days: 20 }).toISODate()!)
    await button(page, 'Enregistrer le suivi').click()
    await expect(page.locator('.coverage-case')).toContainText(
      'Vérification le ' + formatDay(now().minus({ days: 5 }).toISODate()!),
    )
    await noOverflow(page)
    await button(page, 'Créer une tâche').click()
    await button(page, 'Enregistrer').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.goto('/app/taches')
    await expect(page.locator('.task-line')).toContainText('Vérifier la demande')
  } finally {
    await removeTestAccount(account)
  }
})
