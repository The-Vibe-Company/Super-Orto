import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'
import { button, connect, noOverflow, removeTestAccount, register } from './fixture'
import { today } from '../shared/dates'
import type { Letter } from '../shared/letters'

test('Courrier personnalisé · de la fiche du correspondant au PDF, classement et réponse', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/app/correspondants/courriers')
    await button(page, 'Modèles de courriers').click()
    await button(page, 'Nouveau modèle').click()
    await page.getByLabel('Nom du modèle').fill('Avec retour')
    await page.getByLabel('Objet du courrier').fill('Retour pour {{patient}}')
    await page
      .getByLabel('Texte du modèle')
      .fill('Bonjour {{correspondant}}, je vous écris au sujet de ')
    await button(page, 'Prénom').click()
    await page.getByLabel('Texte du modèle').press('End')
    await button(page, 'Enregistrer le modèle').click()
    await expect(page.locator('.letter-model').first()).toContainText('Avec retour')
    await page.keyboard.press('Escape')
    await page.getByRole('link', { name: 'Correspondants', exact: true }).last().click()
    await page.locator('.directory-list button.person').first().click()
    await page.getByRole('link', { name: 'Rédiger un courrier' }).click()
    await page.getByLabel('Choisir un patient').fill('Jade')
    await page.locator('.picker-options button').first().click()
    await page
      .getByRole('combobox', { name: 'Partir d’un modèle' })
      .selectOption({ label: 'Avec retour' })
    await expect(page.getByLabel('Objet du courrier')).toHaveValue('Retour pour Jade Martin')
    await expect(page.getByRole('textbox', { name: 'Texte du courrier', exact: true })).toHaveValue(
      'Bonjour Dr A. Exemple, je vous écris au sujet de Jade',
    )
    await page.getByLabel('Réponse attendue le').fill(today())
    await button(page, 'Enregistrer le brouillon').click()
    await expect(page.locator('.letter-proof')).toContainText('Jade Martin')
    await noOverflow(page)
    await button(page, 'Valider le courrier').click()
    await button(page, 'Confirmer').click()
    await expect(page.locator('.letter-info')).toContainText('Validé')
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      button(page, 'Télécharger le PDF').click(),
    ])
    expect((await PDFDocument.load(await readFile(await file.path()))).getPageCount()).toBe(1)
    await button(page, 'Classer une copie').click()
    await expect(button(page, 'Copie classée')).toBeDisabled()
    await button(page, 'Marquer comme remis').click()
    await button(page, 'Confirmer').click()
    await expect(page.locator('.letter-info')).toContainText('À relancer')
    await button(page, 'Noter la réponse').click()
    await button(page, 'Confirmer').click()
    await expect(page.locator('.letter-info')).toContainText('Réponse reçue')
    await page.locator('.letter-info a').click()
    await button(page, 'Courriers').click()
    await expect(page.locator('.letter-row')).toContainText('Réponse reçue')
    await button(page, 'Documents').click()
    await expect(page.getByText('Retour pour Jade Martin').first()).toBeVisible()
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
test('Le courrier vérifie les coordonnées avant validation et conserve la version validée', async ({
  baseURL,
}) => {
  const account = await register(baseURL!)
  try {
    const { api, root } = account
    const c = await (await api.post(root + '/directory', { data: { name: 'Dr Z.' } })).json()
    const p = await (
      await api.post(root + '/patients', { data: { firstName: 'Nina', lastName: 'Exemple' } })
    ).json()
    const input = {
      patientId: p.id,
      contactId: c.id,
      subject: 'Objet',
      body: 'Texte relu',
      date: today(),
      replyBy: '',
    }
    const path = root + '/letters'
    expect((await api.post(path, { data: { ...input, body: '{{champ}}' } })).status()).toBe(422)
    const draft: Letter = await (await api.post(path, { data: input })).json()
    const url = path + '/' + draft.id
    const status = (to: string, version: number) => api.patch(url, { data: { version, to } })
    expect((await status('delivered', 1)).status()).toBe(409)
    const rename = (version: number, name: string) =>
      api.put(root + '/directory/' + c.id, { data: { version, info: { name } } })
    expect((await rename(1, 'Dr B.')).status()).toBe(200)
    expect((await status('ready', 1)).status()).toBe(409)
    expect((await api.put(url, { data: { version: 1, input } })).status()).toBe(200)
    const results = await Promise.all([status('ready', 2), status('ready', 2)])
    expect(results.map((a) => a.status()).sort()).toEqual([200, 409])
    expect((await api.put(url, { data: { version: 3, input } })).status()).toBe(409)
    expect((await rename(2, 'Dr C.')).status()).toBe(200)
    const [approved] = await (await api.get(path)).json()
    expect(approved.info.recipient).toBe('Dr B.')
  } finally {
    await removeTestAccount(account)
  }
})
