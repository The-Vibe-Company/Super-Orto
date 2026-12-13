import { test, expect } from '@playwright/test'
import { register, connect, button, noOverflow, removeTestAccount } from './fixture'
import { type Ledger } from '../shared/finance'
test('Modèles de devis sur téléphone, échéancier et tarifs conservés après modification', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!)
  try {
    const { root, api } = account
    await api.post(root + '/patients', { data: { firstName: 'Nina', lastName: 'Exemple' } })
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/app/finances?vue=catalogue')
    await button(page, 'Personnaliser Parcours aligneurs').click()
    await page.getByLabel('Intitulé du modèle').fill('Suivi de démonstration')
    await page.getByLabel('Prix unitaire 2').fill('750,10')
    await button(page, 'Enregistrer le modèle').click()
    await expect(button(page, 'Modifier Suivi de démonstration')).toBeVisible()
    await noOverflow(page)
    await button(page, 'Nouveau devis').click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Nina Exemple/ })
      .click()
    await button(page, 'Choisir un modèle de devis').click()
    await page
      .locator('dialog .fee-card')
      .filter({ hasText: 'Suivi de démonstration' })
      .getByRole('button', { name: 'Appliquer' })
      .click()
    await expect(page.getByLabel('Prix unitaire 2')).toHaveValue('750,10')
    await expect(page.locator('.due-chips b')).toHaveCount(7)
    await button(page, 'Enregistrer le devis').click()
    await button(page, 'Marquer comme accepté').click()
    await button(page, 'Confirmer').click()
    await button(page, 'Règlement').click()
    await page.getByLabel('Montant (€)').fill('150')
    await button(page, 'Valider le règlement').click()
    await expect(page.locator('.quote-values')).toContainText('900,10')
    await page.keyboard.press('Escape')
    await button(page, 'Catalogue').click()
    await button(page, 'Modifier Suivi de démonstration').click()
    await page.getByLabel('Prix unitaire 2').fill('150')
    await button(page, 'Enregistrer le modèle').click()
    await button(page, 'Archiver Suivi de démonstration').click()
    await button(page, 'Archives').click()
    await button(page, 'Restaurer').click()
    await button(page, 'Modèles actifs').click()
    await expect(button(page, 'Modifier Suivi de démonstration')).toBeVisible()
    const ledger: Ledger = await (await api.get(root + '/finance')).json()
    expect(ledger.quotes[0].items[1].price).toBe(75010)
    expect(ledger.quotes[0].schedule.map((s) => s.amount)).toEqual([
      15000, 15002, 15002, 15002, 15002, 15001, 15001,
    ])
    await button(page, 'Devis').click()
    await page.getByLabel('Rechercher un devis').fill('série d’aligneurs')
    await expect(page.locator('.finance-row')).toHaveCount(1)
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
test('Catalogue partagé au sein du cabinet, validation et éditions concurrentes', async ({
  baseURL,
}) => {
  const owner = await register(baseURL!)
  const other = await register(baseURL!)
  try {
    const path = owner.root + '/quote-templates'
    const spec = {
      title: 'Bilan',
      items: [{ label: 'Suivi', qty: 1, price: 2000 }],
      count: 3,
      gap: 2,
      deposit: 20,
    }
    for (const partial of [{ count: 60 }, { deposit: 1998 }, { gap: 7 }, { patientId: 'interdit' }])
      expect((await owner.api.post(path, { data: { ...spec, ...partial } })).status()).toBe(422)
    const result = await owner.api.post(path, { data: spec })
    expect(result.status()).toBe(201)
    const { id, version } = await result.json()
    expect(
      (
        await other.api.patch(other.root + '/quote-templates/' + id, {
          data: { version, archived: true },
        })
      ).status(),
    ).toBe(404)
    expect(await (await other.api.get(other.root + '/quote-templates')).json()).toEqual([])
    const responses = await Promise.all(
      [1, 2].map((n) =>
        owner.api.patch(path + '/' + id, { data: { version, spec: { ...spec, title: 'Bilan ' + n } } }),
      ),
    )
    expect(responses.map((r) => r.status()).sort()).toEqual([200, 409])
  } finally {
    await removeTestAccount(owner)
    await removeTestAccount(other)
  }
})
