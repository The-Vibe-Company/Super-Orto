import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { today } from '../shared/dates'
import { type Ledger } from '../shared/finance'
test('Préparer et rapprocher une remise sur mobile, traiter un écart, l’annuler et récupérer les écritures', async ({
  baseURL,
  page,
}, testInfo) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/app/finances?vue=deposits')
    await button(page, 'Nouvelle remise').click()
    await page.getByLabel('Référence interne').fill('Remise fictive')
    await page.getByRole('button', { name: /Sélectionner la liste/ }).click()
    await expect(page.locator('.deposit-net')).toContainText('450,00')
    await button(page, 'Créer la remise').click()
    const modal = page.getByRole('dialog')
    await expect(modal.locator('.deposit-review')).toContainText('À rapprocher')
    const download = page.waitForEvent('download')
    await button(page, 'Bordereau PDF').click()
    const file = await download
    await file.saveAs(testInfo.outputPath('remise.pdf'))
    expect((await PDFDocument.load(await readFile(await file.path()))).getTitle()).toBe(
      'Bordereau B-00001',
    )
    const changes: number[] = []
    page.on('request', (req) => {
      if (req.method() === 'PATCH' && req.url().includes('/deposits/'))
        changes.push(req.postDataJSON().amount)
    })
    await button(page, 'Rapprocher').click()
    await page.getByLabel('Montant du relevé (€)').fill('400')
    await page.getByLabel('Note de rapprochement').fill('Écart fictif')
    expect(changes).toEqual([])
    await button(page, 'Signaler l’écart').click()
    await expect(modal.locator('.deposit-review')).toContainText('Écart à vérifier')
    expect(changes).toEqual([40000])
    await button(page, 'Vérifier l’écart').click()
    await page.getByLabel('Montant du relevé (€)').fill('450')
    await button(page, 'Valider le rapprochement').click()
    await expect(modal.locator('.deposit-review')).toContainText('Rapprochée')
    await button(page, 'Rouvrir').click()
    await page
      .getByRole('dialog', { name: 'Rouvrir le rapprochement ?' })
      .getByRole('button', { name: 'Rouvrir', exact: true })
      .click()
    await expect(modal.locator('.deposit-review')).toContainText('À rapprocher')
    await button(page, 'Annuler la remise').click()
    await page.getByLabel('Motif de l’annulation').fill('Remise de test')
    await button(page, 'Confirmer l’annulation').click()
    await expect(modal.locator('.deposit-review')).toContainText('Annulée')
    await page.keyboard.press('Escape')
    const exp = page.waitForEvent('download')
    await button(page, 'CSV').click()
    expect(await readFile(await (await exp).path(), 'utf8')).toContain('Remise de test')
    await expect(page.locator('.deposit-ready')).toContainText('450,00')
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
test('Une seule remise par écriture, groupes complets, révisions et suppression des exemples', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    const { root, api } = account
    const path = root + '/deposits'
    const get = async (): Promise<Ledger> => (await api.get(root + '/finance')).json()
    const original = await get()
    const data = {
      parts: [6, 8].map((n) => {
        const q = original.quotes.find((q) => q.number === n)!
        return { quoteId: q.id, version: q.version, amount: 200 }
      }),
      payer: 'Patient ou famille',
      amount: 400,
      method: 'Chèque',
      date: today(),
    }
    expect((await api.post(root + '/cash/split', { data })).status()).toBe(201)
    const ledger = await get()
    const combined = ledger.payments.filter((p) => p.bundleId)
    const input = { day: today(), method: 'Chèque', expected: 400, receipts: combined.map((p) => p.id) }
    expect(
      (await api.post(path, { data: { ...input, receipts: [combined[0].id], expected: 200 } })).status(),
    ).toBe(409)
    expect((await api.post(path, { data: { ...input, expected: 399 } })).status()).toBe(409)
    expect((await api.post(path, { data: { ...input, method: 'Espèces' } })).status()).toBe(409)
    const responses = await Promise.all([
      api.post(path, { data: input }),
      api.post(path, { data: input }),
    ])
    expect(responses.map((r) => r.status()).sort()).toEqual([201, 409])
    const batch = await responses.find((r) => r.status() === 201)!.json()
    expect(batch.receipts).toHaveLength(2)
    const one = path + '/' + batch.id
    const match = { action: 'match', amount: 400, postedOn: today(), version: 1 }
    expect((await api.patch(one, { data: match })).status()).toBe(200)
    expect((await api.patch(one, { data: match })).status()).toBe(409)
    const q = ledger.quotes.find((q) => q.id === combined[0].quoteId)!
    const reverse = root + '/quotes/' + q.id + '/payments/' + combined[0].id + '/reverse'
    const correction = { version: q.version, reason: 'Essai' }
    expect((await api.post(reverse, { data: correction })).status()).toBe(409)
    expect(
      (
        await api.patch(one, { data: { version: 2, action: 'cancel', reason: 'Démonstration' } })
      ).status(),
    ).toBe(200)
    expect((await api.post(reverse, { data: correction })).status()).toBe(201)
    expect((await api.post(path, { data: input })).status()).toBe(409)
    expect(
      (await api.post(path, { data: { ...input, receipts: [combined[1].id], expected: 200 } })).status(),
    ).toBe(201)
    expect((await api.delete(root + '/examples', { data: {} })).ok()).toBeTruthy()
    expect(await (await api.get(path)).json()).toEqual([])
  } finally {
    await removeTestAccount(account)
  }
})
