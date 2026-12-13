import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'
import { button, connect, removeTestAccount, noOverflow } from './fixture'
test('Relevé de plusieurs dossiers, périmètre du PDF et du CSV et retrait du journal', async ({
  baseURL,
  page,
}, testInfo) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.setViewportSize({ width: 320, height: 820 })
    await page.goto('/app/finances?vue=accounts')
    const rows = page.locator('.account-row')
    await expect(rows).toHaveCount(7)
    const search = page.getByLabel('Rechercher un compte')
    await search.fill('Louise')
    await page.getByLabel('Choisir Louise Moreau').check()
    await search.fill('Lina')
    await page.getByLabel('Choisir Lina Dupuis').check()
    await search.fill('')
    await noOverflow(page)
    await button(page, 'Relevé familial').click()
    const modal = page.getByRole('dialog')
    await expect(modal.locator('.statement-person')).toHaveCount(2)
    await expect(modal.locator('.statement-summary')).toContainText('350,00')
    const pdfDownload = page.waitForEvent('download')
    await button(page, 'Relevé PDF').click()
    const file = await pdfDownload
    const doc = await PDFDocument.load(await readFile(await file.path()))
    expect(doc.getTitle()).toBe('Relevé familial')
    await file.saveAs(testInfo.outputPath('famille.pdf'))
    for (const withPayments of [true, false]) {
      if (!withPayments) await page.getByLabel('Joindre le journal des règlements').uncheck()
      const csv = page.waitForEvent('download')
      await button(page, 'CSV').click()
      const text = await readFile(await (await csv).path(), 'utf8')
      expect(text.includes('Règlement')).toBe(withPayments)
      expect(text).toContain('Louise Moreau')
      expect(text).toContain('Lina Dupuis')
      expect(text).not.toContain('Alice Petit')
    }
    await page.keyboard.press('Escape')
    await button(page, 'Retirer Lina Dupuis').click()
    await button(page, 'Voir le relevé').click()
    await expect(modal.locator('.statement-person')).toHaveCount(1)
    await noOverflow(page)
    await modal.getByRole('button', { name: /D-00006/ }).click()
    await expect(page.locator('.quote-details')).toContainText('Louise Moreau')
  } finally {
    await removeTestAccount(account)
  }
})

import { today } from '../shared/dates'
import type { Ledger } from '../shared/finance'
test('Un règlement manuel sur deux comptes, les échéances anciennes d’abord et le même identifiant en caisse', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.setViewportSize({ width: 390, height: 810 })
    await page.goto('/app/finances?vue=accounts')
    await page.getByLabel('Choisir Louise Moreau').check()
    await page.getByLabel('Choisir Lina Dupuis').check()
    await button(page, 'Relevé familial').click()
    await button(page, 'Répartir un règlement').click()
    const total = page.getByLabel('Total reçu (€)')
    await expect(total).toHaveValue('350,00')
    await total.fill('201,20')
    await expect(button(page, 'Enregistrer la répartition')).toBeDisabled()
    await button(page, 'Par ancienneté').click()
    await expect(page.getByLabel('Part D-00006 en euros')).toHaveValue('150,00')
    await expect(page.getByLabel('Part D-00008 en euros')).toHaveValue('51,20')
    await button(page, 'Enregistrer la répartition').click()
    await expect(page.getByText('Règlement enregistré', { exact: true })).toBeVisible()
    const file = page.waitForEvent('download')
    await button(page, 'Récapitulatif PDF').click()
    expect((await file).suggestedFilename()).toMatch(/G-[A-F0-9]{8}.pdf$/)
    await button(page, 'Terminer').click()
    await expect(page.locator('.statement-summary')).toContainText('148,80')
    await page.keyboard.press('Escape')
    await button(page, 'Caisse').click()
    await expect(page.locator('.cash-entry').filter({ hasText: /G-[A-F0-9]{8}/ })).toHaveCount(2)
    await noOverflow(page)
    const result: Ledger = await (await account.api.get(account.root + '/finance')).json()
    const added = result.payments.filter((r) => r.bundleId)
    expect(added).toHaveLength(2)
    expect(added[0].bundleId).toBe(added[1].bundleId)
    expect(added.map((p) => p.amount).sort((a, b) => a - b)).toEqual([5120, 15000])
  } finally {
    await removeTestAccount(account)
  }
})
test('Si le deuxième dossier change, aucune écriture du règlement groupé ne passe', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    const { root, api } = account
    const get = async (): Promise<Ledger> => (await api.get(root + '/finance')).json()
    const original = await get()
    const parts = [6, 8].map((n) => {
      const q = original.quotes.find((q) => q.number === n)!
      return { quoteId: q.id, version: q.version, amount: 200 }
    })
    const path = root + '/cash/split'
    const data = { parts, amount: 400, payer: 'Patient ou famille', method: 'Chèque', date: today() }
    expect((await api.post(path, { data: { ...data, parts: [parts[0], parts[0]] } })).status()).toBe(422)
    expect((await api.post(path, { data: { ...data, amount: 100 } })).status()).toBe(422)
    const res = await api.post(path, {
      data: { ...data, parts: [parts[0], { ...parts[1], version: 99 }] },
    })
    expect(res.status()).toBe(409)
    const after = await get()
    expect(after).toEqual(original)
    const responses = await Promise.all([api.post(path, { data }), api.post(path, { data })])
    expect(responses.map((r) => r.status()).sort()).toEqual([201, 409])
    const final = await get()
    expect(final.payments.length).toBe(original.payments.length + 2)
  } finally {
    await removeTestAccount(account)
  }
})
