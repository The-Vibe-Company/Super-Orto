import { test, expect } from '@playwright/test'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { type BookingDesk, type BookingPage, type PublicDesk } from '../shared/booking'
import { type PatientSummary } from '../shared/models'
import { type Visit } from '../shared/planning'

test('Premier rendez-vous sur téléphone, décision au cabinet, lien de suivi et agenda', async ({
  page,
  browser,
  baseURL,
}) => {
  const account = await connect(page, baseURL!, true)
  const family = await browser.newPage({
    baseURL,
    viewport: { width: 375, height: 844 },
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    reducedMotion: 'reduce',
  })
  try {
    await page.goto('/app/familles')
    await page.getByRole('link', { name: /Premières visites/ }).click()
    await button(page, 'Créer la page').click()
    await page.getByLabel('Nom affiché').fill('Azur exemple')
    await page.getByLabel('Lieu fictif').fill('Paris · Cabinet de démonstration')
    await page.getByRole('checkbox').check()
    await button(page, 'Publier la page').click()
    await expect(page.getByAltText('QR code de la page de rendez-vous')).toBeVisible()
    const href = await page.getByLabel('Adresse de prise de rendez-vous').inputValue()
    await family.goto(href)
    await expect(family.getByRole('heading', { name: 'Azur exemple' })).toBeVisible()
    await noOverflow(family)
    await family.locator('.book-range button').first().click()
    await button(family, 'Utiliser un exemple').click()
    await family.getByRole('checkbox').check()
    await button(family, 'Envoyer ma demande').click()
    await expect(family.getByRole('heading', { name: 'Demande envoyée.' })).toBeVisible()
    const follow = await family.getByLabel('Mon lien de suivi').inputValue()
    expect(follow).toContain('/demande#')
    await noOverflow(family)
    await button(page, 'Actualiser les premières visites').click()
    await button(page, 'Confirmer la visite').click()
    await button(page, 'Confirmer le rendez-vous').click()
    await expect(page.getByText('Aucune demande en attente')).toBeVisible()
    await family.goto(follow)
    await expect(family.getByRole('heading', { name: 'Visite confirmée.' })).toBeVisible()
    await expect(family.getByText('Cléo Rivière')).toHaveCount(0)
    await noOverflow(family)
    const { api, root } = account
    const patients: PatientSummary[] = await (await api.get(root + '/patients')).json()
    const p = patients.find((p) => p.firstName === 'Cléo')!
    expect(p.lastName).toBe('Rivière')
    const visits: Visit[] = await (await api.get(root + '/visits')).json()
    expect(visits.find((v) => v.patientId === p.id)).toMatchObject({
      kind: 'Premier bilan',
      status: 'confirmed',
    })
    await page.setViewportSize({ width: 375, height: 844 })
    await button(page, 'Désactiver la page').click()
    await button(page, 'Désactiver').click()
    await expect(page.getByText(/Le cabinet ne propose pas de première visite/)).toBeVisible()
    await noOverflow(page)
    await family.goto(href)
    await expect(family.getByRole('heading', { name: 'Page indisponible' })).toBeVisible()
    await family.goto(follow)
    await expect(family.getByRole('heading', { name: 'Visite confirmée.' })).toBeVisible()
  } finally {
    await family.close()
    await removeTestAccount(account)
  }
})
test('Créneau demandé simultanément, retrait et priorité au planning du cabinet', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!)
  try {
    const { api, root } = account
    const identity = await (await api.get('/api/me')).json()
    const settings = {
      label: 'Cabinet fictif',
      length: 45,
      chair: 1,
      practitionerId: identity.user.id,
      delay: 1,
      horizon: 14,
      weekdays: [1, 2, 3, 4, 5],
      window: 'day',
    }
    const config: BookingPage = await (
      await api.put(root + '/booking', { data: { version: 0, published: true, settings } })
    ).json()
    const path = '/api/booking/open/' + config.slug
    const publicPage: PublicDesk = await (await api.get(path)).json()
    const { minute, day } = publicPage.slots[0]
    expect(Object.keys(publicPage).sort()).toEqual([
      'introduction',
      'label',
      'length',
      'place',
      'slots',
      'version',
    ])
    const data = {
      day,
      minute,
      version: config.version,
      applicant: { firstName: 'Jacques', lastName: 'Exemple', email: 'jacques@example.com' },
      fictional: true,
    }
    const submit = () => api.post(path, { data })
    const result = await Promise.all([submit(), submit()])
    expect(result.map((r) => r.status()).sort()).toEqual([201, 409])
    const { key } = await result.find((r) => r.status() === 201)!.json()
    expect((await api.post('/api/booking/withdraw', { data: { key } })).status()).toBe(200)
    expect((await submit()).status()).toBe(201)
    const desk: BookingDesk = await (await api.get(root + '/booking')).json()
    const b = desk.requests.find((r) => r.state === 'pending')!
    const block = {
      day,
      minute,
      chair: 1,
      kind: 'Indisponibilité',
      length: 45,
      patientId: null,
      practitionerId: null,
    }
    expect((await api.post(root + '/visits', { data: { slot: block } })).status()).toBe(201)
    const decision = {
      action: 'approve',
      version: 1,
      patientId: null,
      practitionerId: identity.user.id,
      chair: 1,
    }
    const decide = root + '/booking/' + b.id
    expect((await api.patch(decide, { data: decision })).status()).toBe(409)
    expect(await (await api.get(root + '/patients')).json()).toHaveLength(0)
    expect((await api.patch(decide, { data: { ...decision, chair: 2 } })).status()).toBe(200)
    expect((await api.patch(decide, { data: { ...decision, chair: 2 } })).status()).toBe(409)
    expect(await (await api.get(root + '/patients')).json()).toHaveLength(1)
  } finally {
    await removeTestAccount(account)
  }
})

test('Une première visite peut rejoindre un dossier existant sans en partager les données', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!)
  try {
    const { api, root } = account
    const viewer = await (await api.get('/api/me')).json()
    const patient = await (
      await api.post(root + '/patients', {
        data: { firstName: 'Cléo', lastName: 'Rivière', goals: 'Note du praticien' },
      })
    ).json()
    const settings = {
      label: 'Cabinet fictif',
      length: 45,
      chair: 1,
      practitionerId: viewer.user.id,
      delay: 1,
      horizon: 14,
      weekdays: [1, 2, 3, 4, 5],
      window: 'day',
    }
    const config: BookingPage = await (
      await api.put(root + '/booking', { data: { settings, version: 0, published: true } })
    ).json()
    const path = '/api/booking/open/' + config.slug
    const desk: PublicDesk = await (await api.get(path)).json()
    const { minute, day } = desk.slots[0]
    const { key } = await (
      await api.post(path, {
        data: {
          day,
          minute,
          version: config.version,
          applicant: { firstName: 'Cléo', lastName: 'Rivière', email: 'cleo@example.com' },
          fictional: true,
        },
      })
    ).json()
    await page.goto('/app/familles/premiere-visite')
    await button(page, 'Confirmer la visite').click()
    await page.locator('.possible-matches').getByRole('button').click()
    await button(page, 'Confirmer le rendez-vous').click()
    await expect(page.getByText('Aucune demande en attente')).toBeVisible()
    expect(await (await api.get(root + '/patients')).json()).toHaveLength(1)
    const result = async () => api.post('/api/booking/receipt', { data: { key } })
    const receipt = await (await result()).json()
    expect(Object.keys(receipt).sort()).toEqual([
      'day',
      'id',
      'label',
      'length',
      'minute',
      'place',
      'state',
    ])
    const visits = await (await api.get(root + '/visits')).json()
    expect(visits[0].patientId).toBe(patient.id)
    await api.patch(root + '/visits/' + visits[0].id + '/status', {
      data: { version: visits[0].version, status: 'cancelled' },
    })
    expect((await (await result()).json()).state).toBe('cancelled')
    await page.getByRole('button', { name: /Historique/ }).click()
    await button(page, 'Effacer la demande').click()
    await button(page, 'Effacer').click()
    await expect(page.getByText('Aucune demande traitée')).toBeVisible()
    expect((await result()).status()).toBe(410)
    expect(await (await api.get(root + '/patients')).json()).toHaveLength(1)
  } finally {
    await removeTestAccount(account)
  }
})
