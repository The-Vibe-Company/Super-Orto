import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { PDFDocument } from 'pdf-lib'
test('Comparer les modèles, ajouter un fichier, télécharger le PDF original et le retirer', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.setViewportSize({ width: 390, height: 850 })
    await page.goto('/app/patients')
    await page.getByRole('link', { name: /Jade Martin/ }).click()
    await button(page, 'Documents').click()
    await expect(page.locator('.doc-photo img')).toHaveCount(2)
    await button(page, 'Comparer').click()
    await button(page, 'Superposer').click()
    await expect
      .poll(() =>
        page
          .locator('.compare-slider img')
          .evaluateAll((imgs) => imgs.every((el) => (el as HTMLImageElement).naturalWidth > 300)),
      )
      .toBe(true)
    await page.getByRole('slider').focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('slider')).toHaveValue('51')
    await page.keyboard.press('Escape')
    const doc = await PDFDocument.create()
    doc.addPage().drawText('Document fictif')
    const buffer = Buffer.from(await doc.save())
    await button(page, 'Ajouter').click()
    await page
      .getByLabel('Fichiers à ajouter')
      .setInputFiles({ name: 'exemple.pdf', mimeType: 'application/pdf', buffer })
    await page.getByLabel('Titre du document').fill('Dépôt de test')
    await button(page, 'Ajouter au dossier').click()
    const article = page.locator('.files-grid article').filter({ hasText: 'Dépôt de test' })
    await expect(article).toHaveCount(1)
    await noOverflow(page)
    const download = page.waitForEvent('download')
    await article.getByRole('link', { name: 'Original' }).click()
    expect(await readFile(await (await download).path())).toEqual(buffer)
    await button(page, 'Historique').click()
    await page.locator('[data-spot^="file/"] a').filter({ hasText: 'Dépôt de test' }).click()
    const original = page.getByRole('dialog', { name: 'Document PDF' })
    await expect(original).toContainText('Dépôt de test')
    const fromHistory = page.waitForEvent('download')
    await original.getByRole('link', { name: 'Télécharger l’original' }).click()
    expect(await readFile(await (await fromHistory).path())).toEqual(buffer)
    await page.keyboard.press('Escape')
    await article.getByRole('button', { name: 'Reclasser Dépôt de test' }).click()
    await page.getByLabel('Titre du document').fill('Modifié')
    await button(page, 'Enregistrer').click()
    await button(page, 'Supprimer Modifié').click()
    await button(page, 'Supprimer').click()
    await expect(page.locator('.files-grid article')).toHaveCount(2)
    await button(page, 'Ajouter').click()
    await page.getByLabel('Fichiers à ajouter').setInputFiles('server/assets/modele.webp')
    await button(page, 'Ajouter au dossier').click()
    await expect(page.locator('.doc-photo img')).toHaveCount(3)
  } finally {
    await removeTestAccount(account)
  }
})
test('La synthèse nominative et les courriers peuvent être classés en PDF', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.goto('/app/patients')
    await page.getByRole('link', { name: /Jade Martin/ }).click()
    await button(page, 'Documents').click()
    await button(page, 'Préparer un PDF').click()
    await page.getByLabel('Joindre les notes de suivi').check()
    await page.getByLabel('Inclure les rendez-vous passés').check()
    await page.getByLabel('Conserver une copie').check()
    const dl = page.waitForEvent('download', { timeout: 10000 })
    await button(page, 'Classer et télécharger').click()
    const file = await dl
    await file.saveAs(test.info().outputPath('fiche.pdf'))
    const doc = await PDFDocument.load(await readFile(await file.path()))
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1)
    expect(doc.getTitle()).toBe('Synthèse du dossier')
    await expect(page.locator('.files-grid')).toContainText('Synthèse du dossier')
  } finally {
    await removeTestAccount(account)
  }
})
