import { test, expect } from '@playwright/test'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { today } from '../shared/dates'
import type { Inventory } from '../shared/operations'
import type { Expense } from '../shared/expenses'
import type { Purchase } from '../shared/purchases'

test('Réassort en deux livraisons, nouveau lot et lien vers la dépense', async ({ baseURL, page }) => {
  const account = await connect(page, baseURL!, true)
  try {
    const { root, api } = account
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/app/stock')
    await page
      .locator('.supply-row', { hasText: 'Boîtes de rangement' })
      .getByLabel('Préparer une commande')
      .click()
    await expect(page.getByLabel('Quantité', { exact: true })).toHaveValue('4')
    await page.getByLabel('Prix unitaire (€)').fill('3,50')
    await button(page, 'Enregistrer le bon').click()
    await expect(page.locator('.purchase-view')).toContainText('14,00')
    const download = page.waitForEvent('download')
    await button(page, 'Bon PDF').click()
    expect((await download).suggestedFilename()).toContain('C-00001')
    await button(page, 'Marquer comme envoyée').click()
    await button(page, 'Confirmer l’envoi').click()
    await button(page, 'Réceptionner').click()
    await page.getByLabel('Quantité reçue', { exact: true }).fill('2')
    await page.getByLabel('N° de lot').fill('BR-150')
    await button(page, 'Ajouter au stock').click()
    await expect(page.locator('.purchase-view')).toContainText('Livraison partielle')
    await button(page, 'Réceptionner').click()
    await expect(page.getByLabel('Quantité reçue', { exact: true })).toHaveValue('2')
    await page.getByLabel('N° de lot').fill('BR-151')
    await button(page, 'Ajouter au stock').click()
    await expect(page.locator('.purchase-view')).toContainText('Reçue')
    await button(page, 'Préparer la dépense').click()
    await expect(page.getByLabel('Montant de la facture (€)')).toHaveValue('14,00')
    await page.getByLabel('Référence de facture').fill('FA-123')
    await button(page, 'Créer la dépense').click()
    await page.getByRole('link', { name: 'Voir la dépense' }).click()
    await expect(page.getByRole('dialog')).toContainText('FA-123')
    await noOverflow(page)
    const inventory: Inventory = await (await api.get(root + '/inventory')).json()
    expect(inventory.supplies.find((s) => s.lot === 'BR-150')?.quantity).toBe(11)
    expect(inventory.supplies.find((s) => s.lot === 'BR-151')?.quantity).toBe(2)
    expect(inventory.history.filter((s) => s.memo === 'Livraison C-00001')).toHaveLength(2)
    const expenses: Expense[] = await (await api.get(root + '/expenses')).json()
    expect(expenses.find((e) => e.reference === 'FA-123')).toMatchObject({ amount: 1400, paidOn: null })
  } finally {
    await removeTestAccount(account)
  }
})
test('Même livraison concurrente, lot incompatible, annulation du reliquat et unicité de la dépense', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!)
  try {
    const { root, api } = account
    const path = root + '/purchases'
    const spec = {
      supplier: 'Fournitures démo',
      expected: today(),
      lines: [
        { label: 'Boîtes', quantity: 6, price: 250, unit: 'unités', minimum: 3, location: 'Réserve' },
      ],
    }
    const result = await api.post(path, { data: spec })
    expect(result.status()).toBe(201)
    const { id } = await result.json()
    const patch = (data: unknown) => api.patch(path + '/' + id, { data })
    const delivery = { position: 0, amount: 2, lot: 'L-05', location: 'Réserve', expiry: '' }
    expect((await patch({ action: 'receive', delivery, version: 1 })).status()).toBe(409)
    expect((await patch({ action: 'order', version: 1 })).status()).toBe(200)
    const receipt = { action: 'receive', delivery, version: 2 }
    const responses = await Promise.all([patch(receipt), patch(receipt)])
    expect(responses.map((r) => r.status()).sort()).toEqual([200, 409])
    expect(
      (await patch({ ...receipt, delivery: { ...delivery, amount: 5 }, version: 3 })).status(),
    ).toBe(409)
    expect(
      (await patch({ ...receipt, delivery: { ...delivery, location: 'Autre' }, version: 3 })).status(),
    ).toBe(409)
    expect((await patch({ version: 3, action: 'edit', spec })).status()).toBe(409)
    const expense = { action: 'expense', amount: 500, dueOn: today(), reference: 'FA-101', version: 3 }
    expect((await patch(expense)).status()).toBe(409)
    expect((await patch({ version: 3, action: 'cancel', reason: 'Démonstration' })).status()).toBe(200)
    expect((await patch({ ...receipt, version: 4 })).status()).toBe(409)
    expect((await patch({ ...expense, version: 4 })).status()).toBe(200)
    expect((await patch({ ...expense, version: 5 })).status()).toBe(409)
    const [purchase]: Purchase[] = await (await api.get(path)).json()
    expect(purchase.deliveries).toHaveLength(1)
    expect(purchase.expenseId).toBeTruthy()
    const inventory: Inventory = await (await api.get(root + '/inventory')).json()
    expect(inventory.supplies).toHaveLength(1)
    expect(inventory.supplies[0].quantity).toBe(2)
  } finally {
    await removeTestAccount(account)
  }
})
