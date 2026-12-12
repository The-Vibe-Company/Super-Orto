import { expect, test } from '@playwright/test'
import { today } from '../shared/dates'
import { button, connect, noOverflow, register, removeTestAccount } from './fixture'
test('Devis, acceptation, paiement partiel, correction, clôture et réouverture', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!)
  try {
    await account.api.post(account.root + '/patients', {
      data: { firstName: 'Nina', lastName: 'Exemple' },
    })
    await page.setViewportSize({ width: 390, height: 850 })
    await page.goto('/app/finances')
    await button(page, 'Nouveau devis').click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Nina Exemple/ })
      .click()
    await page.getByLabel('Intitulé du devis').fill('Démo facturation')
    await page.getByLabel('Libellé 1').fill('Exemple de prestation')
    await page.getByLabel('Prix unitaire 1').fill('300,01')
    await page.getByLabel('Échéances', { exact: true }).fill('3')
    await expect(page.locator('.due-chips b')).toHaveCount(3)
    await button(page, 'Enregistrer le devis').click()
    await button(page, 'Marquer comme accepté').click()
    await button(page, 'Confirmer').click()
    await button(page, 'Règlement').click()
    await page.getByLabel('Montant (€)').fill('40')
    await button(page, 'Valider le règlement').click()
    await expect(page.locator('.quote-values')).toContainText('260,01')
    const dl = page.waitForEvent('download')
    await button(page, 'Reçu PDF R-00001').click()
    expect((await dl).suggestedFilename()).toContain('R-00001')
    await button(page, 'Corriger R-00001').click()
    await page.getByLabel('Motif de la correction').fill('Saisie de démonstration')
    await button(page, 'Compenser ce règlement').click()
    await expect(page.locator('.quote-details')).toContainText('Compensé')
    await page.keyboard.press('Escape')
    await button(page, 'Caisse').click()
    await expect(page.locator('.cash-entry')).toHaveCount(2)
    await button(page, 'Clôturer').click()
    await button(page, 'Confirmer la clôture').click()
    await expect(button(page, 'Rouvrir')).toBeVisible()
    await noOverflow(page)
    await button(page, 'Rouvrir').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Rouvrir', exact: true }).click()
    await expect(button(page, 'Clôturer')).toBeVisible()
  } finally {
    await removeTestAccount(account)
  }
})
test('Deux paiements simultanés, solde, jours figés et réouverture', async ({ baseURL }) => {
  const account = await register(baseURL!)
  const { root, api } = account
  try {
    const patient = await (
      await api.post(root + '/patients', { data: { firstName: 'Joe', lastName: 'Exemple' } })
    ).json()
    const date = today()
    const draft = {
      patientId: patient.id,
      date,
      title: 'Démo',
      items: [{ label: 'Test', qty: 2, price: 550 }],
      schedule: [{ date, amount: 1100 }],
    }
    const q = await (await api.post(root + '/quotes', { data: draft })).json()
    const path = root + '/quotes/' + q.id
    expect((await api.patch(path, { data: { status: 'accepted', version: 1 } })).status()).toBe(200)
    const data = { version: 2, amount: 800, date, method: 'Chèque', payer: 'Patient ou famille' }
    const results = await Promise.all([
      api.post(path + '/payments', { data }),
      api.post(path + '/payments', { data }),
    ])
    expect(results.map((r) => r.status()).sort()).toEqual([201, 409])
    expect((await api.post(path + '/payments', { data: { ...data, version: 3 } })).status()).toBe(409)
    const closure = { day: date, expected: 800, count: 1, cashCount: 0 }
    expect((await api.post(root + '/cash/close', { data: { ...closure, count: 0 } })).status()).toBe(409)
    expect((await api.post(root + '/cash/close', { data: closure })).status()).toBe(201)
    const rest = { ...data, version: 3, amount: 300 }
    expect((await api.post(path + '/payments', { data: rest })).status()).toBe(409)
    const ledger = await (await api.get(root + '/finance')).json()
    expect(ledger.payments).toHaveLength(1)
    expect(
      (await api.post(root + '/cash/' + ledger.closures[0].id + '/reopen', { data: {} })).status(),
    ).toBe(200)
    expect((await api.post(path + '/payments', { data: rest })).status()).toBe(201)
  } finally {
    await removeTestAccount(account)
  }
})
