import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'
import { connect, button, noOverflow, removeTestAccount } from './fixture'
import { stockLink, type Inventory, type InventoryCount } from '../shared/operations'

test('Comptage partiel, filtres, zéro physique et ajustements dans les mouvements', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    const { root, api } = account
    await page.setViewportSize({ width: 320, height: 820 })
    await page.goto('/app/stock')
    await page.getByRole('button', { name: /Dates à vérifier/ }).click()
    await expect(page.locator('.supply-row')).toHaveCount(1)
    await expect(page.locator('.supply-row')).toContainText('Masques')
    await page.getByRole('button', { name: /Au seuil ou moins/ }).click()
    await expect(page.locator('.supply-row')).toContainText('Boîtes de rangement')
    await page.getByRole('button', { name: /Inventaire/ }).click()
    await button(page, 'Compter').click()
    await page.getByLabel(/Quantité comptée · Gants/).fill('18')
    await page.getByLabel('Filtrer le comptage').fill('M-024')
    await page.getByLabel(/Quantité comptée · Masques/).fill('0')
    await page.getByLabel('Note du comptage').fill('Contrôle démo')
    await button(page, 'Vérifier les quantités').click()
    await expect(page.locator('.count-line')).toHaveCount(2)
    await expect(page.locator('.count-line .less')).toHaveText('-8')
    await button(page, 'Valider le comptage').click()
    await expect(page.locator('.count-log')).toContainText('I-00001')
    await expect(page.locator('.count-log')).toContainText('1 écart')
    await page.getByText('Voir les quantités').click()
    await noOverflow(page)
    const download = page.waitForEvent('download')
    await button(page, 'Comptage PDF').click()
    expect((await download).suggestedFilename()).toContain('I-00001')
    const stock: Inventory = await (await api.get(root + '/inventory')).json()
    expect(stock.history[0].memo).toContain('Comptage I-00001')
    expect(stock.history[0].balance).toBe(0)
    expect(stock.history).toHaveLength(5)
    const counts: InventoryCount[] = await (await api.get(root + '/inventory/counts')).json()
    expect(counts[0].entries).toHaveLength(2)
    await api.delete(root + '/examples', { data: {} })
    expect(await (await api.get(root + '/inventory/counts')).json()).toEqual([])
  } finally {
    await removeTestAccount(account)
  }
})
test('Si un mouvement est intervenu, tout le comptage reste à faire', async ({ baseURL, page }) => {
  const account = await connect(page, baseURL!, true)
  try {
    const { root, api } = account
    const path = root + '/inventory'
    const inventory: Inventory = await (await api.get(path)).json()
    const entries = inventory.supplies.map((s) => ({
      id: s.id,
      version: s.version,
      actual: s.quantity + 1,
    }))
    const changed = entries[1]
    expect(
      (
        await api.post(path + '/' + changed.id + '/movements', {
          data: { delta: 2, version: changed.version },
        })
      ).status(),
    ).toBe(201)
    const before = await (await api.get(path)).json()
    expect((await api.post(path + '/counts', { data: { entries } })).status()).toBe(409)
    expect(await (await api.get(path)).json()).toEqual(before)
    expect(await (await api.get(path + '/counts')).json()).toEqual([])
    expect(
      (await api.post(path + '/counts', { data: { entries: [entries[0], entries[0]] } })).status(),
    ).toBe(422)
  } finally {
    await removeTestAccount(account)
  }
})
test('Créer les étiquettes PDF et retrouver le lot après une connexion depuis le QR', async ({
  baseURL,
  page,
  browser,
}, testInfo) => {
  const account = await connect(page, baseURL!, true)
  const fresh = await browser.newPage({ baseURL, viewport: { width: 375, height: 835 } })
  try {
    const { root, api, clinic, user } = account
    const inventory: Inventory = await (await api.get(root + '/inventory')).json()
    const target = inventory.supplies[0]
    const link = stockLink(target.id, clinic)
    await page.goto('/app/stock')
    await button(page, 'Étiquettes').click()
    const download = page.waitForEvent('download')
    await button(page, 'Étiquettes PDF').click()
    const file = await download
    await file.saveAs(testInfo.outputPath('etiquettes.pdf'))
    const doc = await PDFDocument.load(await readFile(await file.path()))
    expect(doc.getPageCount()).toBe(1)
    await fresh.goto(link)
    await expect(fresh).toHaveURL(/connexion\?lot=/)
    await fresh.getByLabel('Adresse e-mail').fill(user.email)
    await fresh.locator('#password').fill(user.password)
    await button(fresh, 'Se connecter').click()
    await expect(fresh.locator('.supply-row')).toHaveCount(1)
    await expect(fresh.locator('.supply-row')).toContainText(target.label)
    await noOverflow(fresh)
    await button(fresh, 'Voir tout le stock').click()
    await expect(fresh.locator('.supply-row')).toHaveCount(4)
    await fresh.getByLabel('Chercher un lot').fill(baseURL + link)
    await expect(fresh.locator('.supply-row')).toHaveCount(1)
    await fresh.goto(stockLink(target.id, '12345678-4321-4987-8167-456789012345'))
    await expect(fresh.locator('.scanned-supply')).toContainText('Lot introuvable')
    await expect(fresh.locator('.supply-row')).toHaveCount(0)
  } finally {
    await fresh.close()
    await removeTestAccount(account)
  }
})
