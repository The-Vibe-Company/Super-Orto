import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { button, connect, noOverflow, removeTestAccount, register } from './fixture'
import type { Contact } from '../shared/directory'

test('Annuaire sur téléphone · création depuis le dossier, mise à jour et archivage', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!)
  try {
    await page.setViewportSize({ width: 375, height: 844 })
    await page.goto('/app/patients')
    await button(page, 'Nouveau patient').first().click()
    await page.getByLabel('Prénom *').fill('Nino')
    await page.getByLabel('Nom *', { exact: true }).fill('Test')
    await button(page, 'Entourage').click()
    await page.getByLabel('Correspondant ou praticien adresseur').fill('Dr Justine Été')
    await button(page, 'Créer une fiche').click()
    await expect(page.getByLabel('Nom du correspondant')).toHaveValue('Dr Justine Été')
    await page.getByLabel('Cabinet ou structure').fill('Cabinet test')
    await page.locator('#contact-form input[name=city]').fill('Paris')
    await button(page, 'Ajouter à l’annuaire').click()
    await expect(page.locator('.referrer-field .picked')).toContainText('Dr Justine Été')
    await button(page, 'Créer le dossier').click()
    await page.getByRole('link', { name: 'Dr Justine Été' }).click()
    await expect(page.locator('.contact-card')).toContainText('Nino Test')
    await noOverflow(page)
    await button(page, 'Modifier le correspondant').click()
    await page.getByLabel('Nom du correspondant').fill('Dr Justine Hiver')
    await button(page, 'Enregistrer').click()
    await expect(page.locator('.contact-card h2')).toHaveText('Dr Justine Hiver')
    const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'CSV').click()])
    const text = await readFile(await file.path(), 'utf8')
    expect(text).toContain('Dr Justine Hiver')
    expect(text).not.toContain('Nino')
    await page.locator('.contact-cases a.person').click()
    await page.getByRole('link', { name: 'Dr Justine Hiver' }).click()
    await button(page, 'Archiver la fiche').click()
    await button(page, 'Archiver').click()
    await expect(page.locator('.directory-list')).toContainText('Aucun correspondant')
    await page.getByLabel('Archives', { exact: true }).check()
    await page.locator('.directory-list button.person').click()
    await expect(page.locator('.contact-card')).toContainText('Nino Test')
    await button(page, 'Réactiver la fiche').click()
    await button(page, 'Réactiver').click()
    await page.getByLabel('Archives', { exact: true }).uncheck()
    await page.getByLabel('Chercher un correspondant').fill('hiver par')
    await expect(page.locator('.directory-list button.person')).toHaveCount(1)
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
test('Les contacts restent dans leur cabinet et un rattachement ne peut écraser une édition récente', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  const other = await register(baseURL!)
  try {
    const { root, api } = account
    const contacts: Contact[] = await (await api.get(root + '/directory')).json()
    const c = contacts[0]
    expect(contacts).toHaveLength(4)
    const data = { firstName: 'Exemple', lastName: 'Unique', referrerId: c.id }
    expect((await other.api.post(other.root + '/patients', { data })).status()).toBe(409)
    const clean = { name: c.name.toUpperCase(), city: c.city, email: c.email, practice: c.practice }
    expect((await api.post(root + '/directory', { data: clean })).status()).toBe(409)
    const saved = await (await api.post(root + '/patients', { data })).json()
    expect(saved.referrer).toBe(c.name)
    await page.goto('/app/correspondants?fiche=' + contacts[1].id)
    await button(page, 'Rattacher').click()
    await page.getByLabel('Choisir un patient').fill('Unique')
    await page.locator('.picker-options button').first().click()
    await expect(page.locator('.warning-line')).toContainText(c.name)
    await button(page, 'Confirmer le rattachement').click()
    await expect(page.locator('.contact-card')).toContainText('Exemple Unique')
    expect(
      (
        await api.post(root + '/directory/' + c.id + '/patients', {
          data: { patientId: saved.id, version: saved.version },
        })
      ).status(),
    ).toBe(409)
    expect((await api.delete(root + '/examples', { data: {} })).ok()).toBeTruthy()
    const after: Contact[] = await (await api.get(root + '/directory')).json()
    expect(after.map((c) => c.id)).toEqual([contacts[1].id])
    const dossier = await (await api.get(root + '/patients/' + saved.id)).json()
    expect(dossier.patient.referrerId).toBe(contacts[1].id)
  } finally {
    await removeTestAccount(account)
    await removeTestAccount(other)
  }
})
