import { test, expect } from '@playwright/test'
import { connect, register, removeTestAccount, noOverflow, button } from './fixture'
import { homeRef, type Household } from '../shared/households'
import type { PatientSummary } from '../shared/models'

test('Foyer de fratrie, relevé et lien partagé, retrait sur modification et plusieurs foyers sur mobile', async ({
  baseURL,
  page,
  browser,
}) => {
  const account = await connect(page, baseURL!, true)
  const { root, api } = account
  const publicView = await browser.newContext({
    baseURL,
    viewport: { width: 375, height: 812 },
    extraHTTPHeaders: { origin: baseURL! },
  })
  const phone = await publicView.newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  try {
    await page.goto('/app/familles')
    await page.getByRole('button', { name: /Foyers 1/ }).click()
    await expect(page.getByRole('heading', { name: 'Famille Martin' })).toBeVisible()
    await expect(page.locator('.home-members .person')).toHaveCount(2)
    await button(page, 'Relevé du foyer').click()
    await expect(page.getByRole('dialog')).toContainText('Jade Martin')
    await expect(page.getByRole('dialog')).not.toContainText('Zoé Martin')
    await button(page, 'Fermer').click()
    await button(page, 'Partager l’agenda').click()
    const modal = page.getByRole('dialog')
    await expect(modal.getByLabel('Nom visible par la famille')).toHaveCount(2)
    await button(page, 'Retirer Jade Martin').click()
    await modal.getByRole('button', { name: 'Jade Martin' }).click()
    await modal.getByRole('checkbox').check()
    await button(page, 'Créer le lien privé').click()
    const url = await page.getByLabel('Lien à usage privé').inputValue()
    const key = new URL(url).hash.slice(1)
    await phone.goto(url)
    await expect(phone.getByRole('heading', { name: 'Vos rendez-vous' })).toBeVisible()
    const view = () => publicView.request.post('/api/family/view', { data: { key } })
    const data = await (await view()).json()
    expect(data.patients).toHaveLength(2)
    expect(JSON.stringify(data)).not.toMatch(
      /Camille Martin|camille.martin|Famille Martin|00 00 00 00 90|household/,
    )
    await button(page, 'Fermer').click()
    await expect(page.locator('.household-foot')).toContainText('1 lien actif')
    await button(page, 'Modifier le foyer').click()
    await button(page, 'Détacher Zoé Martin').click()
    await button(page, 'Enregistrer les modifications').click()
    await expect(page.locator('.home-members .person')).toHaveCount(1)
    expect((await view()).status()).toBe(410)
    await page.setViewportSize({ width: 360, height: 800 })
    await button(page, 'Nouveau foyer').click()
    await page.getByLabel('Choisir un patient').fill('Jade')
    await modal.getByRole('button', { name: /Jade Martin/ }).click()
    await expect(page.getByLabel('Contact principal')).toHaveValue('Camille Martin')
    await page.getByLabel('Nom du foyer').fill('Deuxième foyer')
    await button(page, 'Ajouter un dossier').click()
    await page.getByLabel('Choisir un patient').fill('Louise')
    await modal.getByRole('button', { name: /Louise Moreau/ }).click()
    await button(page, 'Créer le foyer').click()
    await expect(modal).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Deuxième foyer' })).toBeVisible()
    await noOverflow(page)
    await page.getByLabel('Rechercher un foyer').fill('deuxieme')
    await expect(page.getByLabel('Rechercher un foyer')).toHaveValue('deuxieme')
    await expect(page.locator('.household-index option')).toHaveCount(1)
    await page.getByLabel('Rechercher un foyer').fill('jade')
    await expect(page.locator('.household-index option')).toHaveCount(2)
    await page.getByLabel('Rechercher un foyer').clear()
    await button(page, 'Relevé du foyer').click()
    await expect(modal.locator('.statement-person')).toHaveCount(2)
    await modal.locator('.statement-person button').first().click()
    await expect(modal).toContainText('Prestation fictive')
    await button(page, 'Fermer').click()
    await expect(modal.locator('.statement-person')).toHaveCount(2)
    await button(page, 'Fermer').click()
    const homes: Household[] = await (await api.get(root + '/households')).json()
    await page.goto('/app/patients/' + homes[0].patientIds[0] + '?onglet=famille&vue=homes')
    await expect(page.getByLabel('Foyer sélectionné').locator('option')).toHaveCount(2)
    await button(page, 'Supprimer le foyer').click()
    await modal.getByRole('button', { name: 'Supprimer le foyer' }).click()
    await expect(page.locator('.household-index option')).toHaveCount(1)
    expect(await (await api.get(root + '/patients')).json()).toHaveLength(16)
    expect(errors).toEqual([])
    await noOverflow(page)
  } finally {
    await publicView.close()
    await removeTestAccount(account)
  }
})

test('Un foyer ne rattache aucun homonyme par défaut, ne partage que ses membres et suit les suppressions de dossiers', async ({
  baseURL,
}) => {
  const a = await register(baseURL!)
  const { root, api } = a
  try {
    const homes = async (): Promise<Household[]> => (await api.get(root + '/households')).json()
    const patients: PatientSummary[] = []
    for (const firstName of ['Maya', 'Eden', 'Milo']) {
      const r = await api.post(root + '/patients', {
        data: { firstName, lastName: 'Fictif', guardianName: 'Lou Fictif' },
      })
      patients.push(await r.json())
    }
    const ids = patients.map((p) => p.id)
    expect(await homes()).toEqual([])
    const create = (patientIds: string[]) =>
      api.post(root + '/households', { data: { label: 'Famille Fictif', patientIds } })
    expect((await create([ids[0], ids[0]])).status()).toBe(422)
    const r = await create(ids.slice(0, 2))
    expect(r.status()).toBe(201)
    const h: Household = await r.json()
    const share = (id: string, fromGroup = true) =>
      api.post(root + '/families', {
        data: { days: 7, patients: [{ id, alias: 'A' }], household: fromGroup ? homeRef(h) : undefined },
      })
    expect((await share(ids[2])).status()).toBe(422)
    const key = (await (await share(ids[0])).json()).key
    const independent = (await (await share(ids[1], false)).json()).key
    const view = (key: string) => api.post('/api/family/view', { data: { key } })
    expect((await view(key)).status()).toBe(200)
    const modify = () =>
      api.put(root + '/households/' + h.id, {
        data: { label: 'Autre nom', patientIds: ids.slice(0, 2), version: h.version },
      })
    expect((await Promise.all([modify(), modify()])).map((r) => r.status()).sort()).toEqual([200, 409])
    expect((await view(key)).status()).toBe(410)
    expect((await view(independent)).status()).toBe(200)
    expect((await share(ids[0])).status()).toBe(409)
    const archive = async (p: PatientSummary) => {
      const url = root + '/patients/' + p.id
      expect(
        (await api.patch(url + '/archive', { data: { version: p.version, archived: true } })).status(),
      ).toBe(200)
      expect((await api.delete(url, { data: { version: p.version + 1 } })).status()).toBe(200)
    }
    await archive(patients[0])
    expect((await homes())[0].patientIds).toEqual([ids[1]])
    await archive(patients[1])
    expect(await homes()).toEqual([])
    expect((await api.post(root + '/examples', { data: {} })).status()).toBe(201)
    const member = (await homes())[0].patientIds[0]
    await create([ids[2], member])
    expect((await api.delete(root + '/examples', { data: {} })).status()).toBe(200)
    expect((await homes()).map((h) => h.patientIds)).toEqual([[ids[2]]])
  } finally {
    await removeTestAccount(a)
  }
})
