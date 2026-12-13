import { test, expect } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { button, noOverflow, removeTestAccount, connect } from './fixture'
import { type UnlinkedReferrer } from '../shared/directory'
import { vCard } from '../src/lib/vcard'
import type { PatientSummary } from '../shared/models'

test('Favoris, coordonnées portables et filtres de l’annuaire sur mobile', async ({
  baseURL,
  page,
}, testInfo) => {
  const account = await connect(page, baseURL!, true)
  try {
    const { api, root } = account
    const c = await (
      await api.post(root + '/directory', {
        data: {
          name: 'Dr Ève Démo',
          specialty: 'Orthodontie',
          phone: '00 00 00 00 00',
          city: 'Bordeaux',
          practice: 'Cabinet Exemple',
          notes: 'Ne pas transférer',
        },
      })
    ).json()
    await page.setViewportSize({ width: 320, height: 820 })
    await page.goto('/app/correspondants')
    await page.getByRole('button', { name: /À compléter/ }).click()
    const cards = page.locator('.directory-list button.person')
    await expect(cards).toHaveCount(1)
    await cards.first().click()
    await button(page, 'Ajouter aux favoris').click()
    await noOverflow(page)
    await page.reload()
    await expect(button(page, 'Retirer des favoris')).toBeVisible()
    await button(page, 'Carte de visite').click()
    const img = page.getByRole('img', { name: 'Code QR des coordonnées professionnelles' })
    await expect(img).toBeVisible()
    const qr = await img.getAttribute('src')
    await writeFile(testInfo.outputPath('contact.png'), Buffer.from(qr!.split(',')[1], 'base64'))
    const file = page.waitForEvent('download')
    await button(page, 'Télécharger la vCard').click()
    const text = await readFile(await (await file).path(), 'utf8')
    expect(text).toEqual(vCard(c))
    expect(text).not.toContain('Ne pas transférer')
    await noOverflow(page)
    await button(page, 'Fermer').last().click()
    await button(page, 'Annuaire').click()
    await page.getByRole('button', { name: /Favoris/ }).click()
    await expect(cards).toHaveCount(1)
    await expect(cards.first()).toContainText('Ève Démo')
    await page.getByRole('button', { name: /^Tous/ }).click()
    await page.getByLabel('Trier les correspondants').selectOption('city')
    await expect(cards.first()).toContainText('Bordeaux')
    await page.getByLabel('Trier les correspondants').selectOption('patients')
    await expect(cards.last()).toContainText('Bordeaux')
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
test('Rattacher un groupe d’adresseurs importés et refuser le remplacement d’un dossier modifié', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!)
  try {
    const { api, root } = account
    const c = await (
      await api.post(root + '/directory', { data: { name: 'Dr Élise Été', city: 'Lyon' } })
    ).json()
    const profiles = ['Jade', 'Alan', 'Noé', 'Lise'].map((firstName, i) => ({
      firstName,
      lastName: 'Fictif',
      referrer: i === 3 ? 'Dr Automne' : 'Docteur Elise Ete',
    }))
    expect(
      (await api.post(root + '/transfer/import', { data: { demoOnly: true, profiles } })).status(),
    ).toBe(201)
    await page.setViewportSize({ width: 390, height: 850 })
    await page.goto('/app/reprise')
    await page.getByRole('link', { name: 'Ouvrir l’annuaire' }).click()
    await page.locator('.referral-alert').click()
    await page.locator('.referral-options button').first().click()
    await expect(page.getByRole('dialog').last()).toContainText('Un nom similaire')
    await page.getByRole('dialog').last().locator('.referral-options button').click()
    await page.getByRole('checkbox', { name: /Jade Fictif/ }).check()
    await noOverflow(page)
    await button(page, 'Relier 1 dossier').click()
    await expect(page.locator('.contact-card')).toContainText('Jade Fictif')
    await expect(page.locator('.contact-card')).not.toContainText('Alan Fictif')
    const unlinked = async (): Promise<UnlinkedReferrer[]> =>
      (await api.get(root + '/directory/unlinked')).json()
    const free = await unlinked()
    expect(free).toHaveLength(3)
    const { label } = free[0]
    const batch = free.filter((row) => row.label === label).map(({ id, version }) => ({ id, version }))
    expect(batch).toHaveLength(2)
    expect(
      (
        await api.patch(root + '/transfer/reference/' + batch[1].id, {
          data: { sourceRef: 'AN-145', version: batch[1].version },
        })
      ).status(),
    ).toBe(200)
    const path = root + '/directory/' + c.id + '/reconcile'
    expect(
      (await api.post(path, { data: { label, version: c.version, profiles: batch } })).status(),
    ).toBe(409)
    expect(await unlinked()).toHaveLength(3)
    await page.goto('/app/correspondants')
    await page.locator('.referral-alert').click()
    await page.locator('.referral-options button').last().click()
    await button(page, 'Créer une fiche').click()
    await expect(page.getByLabel('Nom du correspondant')).toHaveValue('Dr Automne')
    await button(page, 'Ajouter à l’annuaire').click()
    await button(page, 'Tout sélectionner').click()
    await button(page, 'Relier 1 dossier').click()
    await expect(page.locator('.contact-card')).toContainText('Lise Fictif')
    const people: PatientSummary[] = await (await api.get(root + '/patients')).json()
    expect(people.filter((p) => p.referrerId)).toHaveLength(2)
    expect(people.find((p) => p.firstName === 'Jade')?.referrerId).toBe(c.id)
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
