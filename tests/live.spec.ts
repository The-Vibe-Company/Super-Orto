import { test, expect } from '@playwright/test'
import { connect, button, removeTestAccount } from './fixture'
import { today } from '../shared/dates'

test('Deux postes du même cabinet suivent les arrivées en direct sans perdre une saisie', async ({
  baseURL,
  page,
  browser,
}) => {
  const account = await connect(page, baseURL!)
  const context = await browser.newContext({
    baseURL,
    storageState: await account.api.storageState(),
    viewport: { width: 1200, height: 800 },
  })
  const second = await context.newPage()
  const errors: string[] = []
  try {
    for (const window of [page, second]) window.on('pageerror', (e) => errors.push(e.message))
    await Promise.all([page.goto('/app/patients'), second.goto('/app/accueil')])
    for (const window of [page, second])
      await expect(button(window, 'Actualiser le cabinet · En direct')).toBeVisible({ timeout: 10000 })
    const { root, api } = account
    const created = await api.post(root + '/patients', {
      data: { firstName: 'Aurore', lastName: 'Exemple' },
    })
    expect(created.status()).toBe(201)
    const { id: patientId } = await created.json()
    await expect(page.locator('.pt-row .person')).toContainText('Aurore Exemple', { timeout: 5000 })
    await button(page, 'Nouveau patient').first().click()
    await page.getByLabel('Prénom *').fill('Ne pas effacer')
    const visit = await api.post(root + '/visits', {
      data: {
        slot: {
          patientId,
          practitionerId: null,
          day: today(),
          minute: 580,
          length: 30,
          chair: 1,
          kind: 'Premier bilan',
        },
      },
    })
    expect(visit.status()).toBe(201)
    await expect(second.locator('.queue-card')).toContainText('Aurore Exemple', { timeout: 5000 })
    await button(second, 'Arrivé').click()
    await expect(page.locator('a[href="/app/accueil"] .nav-count')).toHaveText('1', { timeout: 5000 })
    await expect(page.getByLabel('Prénom *')).toHaveValue('Ne pas effacer')
    await page.keyboard.press('Escape')
    expect(errors).toEqual([])
  } finally {
    await context.close()
    await removeTestAccount(account)
  }
})
