import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'
import { today } from '../shared/dates'
import { type Expense } from '../shared/expenses'
import { button, connect, noOverflow, register, removeTestAccount } from './fixture'

test('Trésorerie sur mobile · saisie, justificatif, échéancier et bilan', async ({ page, baseURL }) => {
  const account = await connect(page, baseURL!)
  try {
    await page.setViewportSize({ width: 375, height: 844 })
    await page.goto('/app/finances')
    await button(page, 'Trésorerie').click()
    await expect(page.getByRole('heading', { name: 'Trésorerie' })).toBeVisible()
    await noOverflow(page)
    await button(page, 'Nouvelle dépense').click()
    await page.getByLabel('Fournisseur', { exact: true }).fill('Azur exemple')
    await page.getByLabel('Libellé de la dépense').fill('Maintenance fictive')
    await page.getByLabel('Montant TTC').fill('123,45')
    await page.getByLabel('Répéter la dépense').check()
    await expect(page.locator('.expense-note')).toContainText('370,35')
    await button(page, 'Enregistrer la dépense').click()
    await expect(page.getByRole('heading', { name: 'Détail de la dépense' })).toBeVisible()
    const file = 'server/assets/modele.webp'
    await page.getByLabel('Justificatif fictif').setInputFiles(file)
    const [proof] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('link', { name: /Télécharger/ }).click(),
    ])
    expect(await readFile(await proof.path())).toEqual(await readFile(file))
    await button(page, 'Marquer comme payée').click()
    await button(page, 'Confirmer le paiement').click()
    await expect(page.locator('.expense-detail')).toContainText('Payée')
    await page.keyboard.press('Escape')
    await expect(page.locator('.budget-breakdown')).toContainText('-123,45')
    const [pdf] = await Promise.all([page.waitForEvent('download'), button(page, 'Bilan PDF').click()])
    const bill = await PDFDocument.load(await readFile(await pdf.path()))
    expect(bill.getPageCount()).toBeGreaterThan(0)
    const [csv] = await Promise.all([page.waitForEvent('download'), button(page, 'CSV du mois').click()])
    expect(await readFile(await csv.path(), 'utf8')).toContain('Maintenance fictive')
    await noOverflow(page)
    await button(page, 'Mois suivant').click()
    await expect(page.locator('.expense-entry')).toHaveCount(1)
    await page.locator('.expense-entry').click()
    await button(page, 'Annuler la dépense').click()
    await page.getByLabel('Motif de l’annulation').fill('Fin de la série fictive')
    await page.getByLabel(/Annuler aussi/).check()
    await button(page, 'Confirmer l’annulation').click()
    await expect(page.locator('.expense-detail')).toContainText('Annulée')
    await page.keyboard.press('Escape')
    await page.getByLabel('Filtrer les dépenses').selectOption('voided')
    await expect(page.locator('.expense-entry')).toHaveCount(2)
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
test('Une dépense est comptée une seule fois après deux validations simultanées', async ({
  baseURL,
}) => {
  const account = await register(baseURL!)
  try {
    const { api, root } = account
    const url = root + '/expenses'
    const { id } = await (
      await api.post(url, {
        data: {
          expense: {
            title: 'Exemple',
            category: 'Matériel',
            supplier: 'Azur',
            dueOn: today(),
            amount: 1250,
          },
        },
      })
    ).json()
    const data = { version: 1, action: 'pay', payment: { paidOn: today(), method: 'Virement' } }
    const result = await Promise.all([0, 1].map(() => api.patch(url + '/' + id, { data })))
    expect(result.map((r) => r.status()).sort()).toEqual([200, 409])
    const list: Expense[] = await (await api.get(url)).json()
    expect(list).toHaveLength(1)
    expect(list[0].paidOn).toBe(today())
    expect((await api.patch(url + '/' + id, { data: { ...data, version: 2 } })).status()).toBe(409)
  } finally {
    await removeTestAccount(account)
  }
})
