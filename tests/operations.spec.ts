import { expect, test } from '@playwright/test'
import { button, connect, removeTestAccount, noOverflow } from './fixture'
import { now, today } from '../shared/dates'
import type { Inventory } from '../shared/operations'

test('Laboratoire · avertir avant la séance, réceptionner et produire le bon', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.goto('/app/laboratoire')
    await expect(page.locator('.lab-card')).toHaveCount(4)
    await button(page, 'Réceptionner').click()
    await expect(page.locator('.lab-card .warning-line')).toHaveCount(0)
    await button(page, 'Nouvelle commande').click()
    await page.getByLabel('Choisir un patient').fill('Louise Moreau')
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Louise Moreau/ })
      .click()
    await page.getByLabel('Dispositif').fill('Exemple de prototype')
    await page.locator('#lab-form input[name=supplier]').fill('Fournisseur test')
    await page.getByLabel('Retour prévu').fill(now().plus({ days: 3 }).toISODate()!)
    await page.getByLabel('Rendez-vous lié').selectOption({ index: 1 })
    await expect(page.getByText('Le rendez-vous précède le retour prévu.')).toBeVisible()
    await button(page, 'Enregistrer').click()
    const card = page.locator('.lab-card', { hasText: 'Exemple de prototype' })
    await expect(card).toContainText('Retour prévu après la séance')
    const event = page.waitForEvent('download')
    await card.getByLabel('Télécharger le bon PDF').click()
    expect((await event).suggestedFilename()).toMatch(/\.pdf$/)
    await card.getByRole('link', { name: /Louise/ }).click()
    await expect(page).toHaveURL(/onglet=laboratoire/)
    await expect(page.locator('.lab-card')).toHaveCount(1)
    await page.setViewportSize({ width: 360, height: 800 })
    await button(page, 'Marquer envoyé').click()
    await button(page, 'Réceptionner').click()
    await expect(page.locator('.lab-card')).toContainText('Au cabinet')
    await noOverflow(page)
    await button(page, 'Marquer remis').click()
    await expect(page.locator('.lab-card')).toHaveCount(0)
    await page.getByRole('button', { name: /Terminées/ }).click()
    await expect(page.locator('.lab-card')).toContainText('Remis')
  } finally {
    await removeTestAccount(account)
  }
})

test('Stock · historique figé, sorties concurrentes et persistance après retrait des exemples', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  const { root, api } = account
  const get = async (): Promise<Inventory> => (await api.get(root + '/inventory')).json()
  try {
    await page.setViewportSize({ width: 375, height: 844 })
    await page.goto('/app/stock')
    await button(page, 'Nouveau lot').click()
    await page.getByLabel('Produit', { exact: true }).fill('Pochettes bleues')
    await page.getByLabel('N° de lot').fill('SB-2026')
    await page.getByLabel('Quantité initiale').fill('4')
    await page.getByLabel('Date de péremption').fill(today())
    await button(page, 'Enregistrer').click()
    const line = page.locator('.supply-row', { hasText: 'Pochettes bleues' })
    await expect(line).toContainText('Échéance sous 30 jours')
    await noOverflow(page)
    await line.getByRole('button', { name: 'Sortie' }).click()
    await page.getByLabel('Quantité').fill('2')
    await page.getByLabel('Choisir un patient').fill('Louise Moreau')
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Louise/ })
      .click()
    await button(page, 'Confirmer la sortie').click()
    await expect(line.locator('.supply-qty b')).toHaveText('2')
    await line.getByLabel('Modifier le lot').click()
    await page.getByLabel('N° de lot').fill('SB-2027')
    await button(page, 'Enregistrer').click()
    await expect(line).toContainText('SB-2027')
    await line.getByLabel('Historique du lot').click()
    await expect(page.locator('.stock-move').first()).toContainText('SB-2026')
    await page.getByRole('link', { name: 'Louise Moreau' }).click()
    await page.getByRole('button', { name: 'Laboratoire', exact: true }).click()
    await expect(page.locator('.inventory-trace')).toContainText('SB-2026')
    const item = (await get()).supplies.find((s) => !s.isExample)!
    const move = (delta: number) =>
      api.post(root + '/inventory/' + item.id + '/movements', { data: { delta, version: item.version } })
    expect((await move(-3)).status()).toBe(409)
    const both = await Promise.all([move(-2), move(-2)])
    expect(both.map((r) => r.status()).sort()).toEqual([201, 409])
    expect((await api.delete(root + '/examples', { data: {} })).ok()).toBeTruthy()
    const rest = await get()
    expect(rest.supplies).toHaveLength(1)
    expect(rest.supplies[0].quantity).toBe(0)
    expect(rest.history).toHaveLength(3)
    expect(rest.history.every((s) => !s.patientId)).toBeTruthy()
    expect(await (await api.get(root + '/lab')).json()).toEqual([])
  } finally {
    await removeTestAccount(account)
  }
})
