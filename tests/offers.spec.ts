import { expect, test } from '@playwright/test'
import { connect, button, register, removeTestAccount, noOverflow } from './fixture'
import { now, today } from '../shared/dates'
import { type Task, type Visit } from '../shared/planning'
import { type CreatedLink, type FamilyView } from '../shared/family'

const nextMonday = () => now().plus({ weeks: 2 }).startOf('week').toISODate()!
test('Annulation compatible, sélection par la famille et retrait de la file d’attente', async ({
  baseURL,
  page,
  browser,
}) => {
  const account = await connect(page, baseURL!)
  const { api, root } = account
  const other = await browser.newContext({
    baseURL,
    viewport: { width: 360, height: 800 },
    reducedMotion: 'reduce',
  })
  const phone = await other.newPage()
  try {
    const ids: string[] = []
    for (const name of ['Lou', 'Alix']) {
      const p = await api.post(root + '/patients', { data: { firstName: name, lastName: 'Fictif' } })
      ids.push((await p.json()).id)
    }
    const day = nextMonday()
    const link: CreatedLink = await (
      await api.post(root + '/families', {
        data: { days: 30, patients: [{ id: ids[1], alias: 'Essai' }] },
      })
    ).json()
    const booked = await api.post(root + '/visits', {
      data: {
        slot: { patientId: ids[0], day, minute: 950, length: 40, chair: 2, kind: 'Consultation' },
      },
    })
    const [v] = await booked.json()
    await page.setViewportSize({ width: 390, height: 850 })
    await page.goto('/app/taches?vue=waiting')
    await button(page, 'Nouvelle tâche').click()
    await page.getByRole('button', { name: /Alix Fictif/ }).click()
    await page.getByLabel('Arrivée au plus tôt').fill('16:00')
    await page.getByLabel('Départ au plus tard').fill('17:00')
    await button(page, 'Enregistrer').click()
    await expect(page.locator('.task-line')).toContainText('16:00 – 17:00')
    await expect(page.locator('.free-slot')).toHaveCount(0)
    expect(
      (
        await api.patch(root + '/visits/' + v.id + '/status', {
          data: { version: v.version, status: 'cancelled' },
        })
      ).ok(),
    ).toBeTruthy()
    await page.goto('/app/agenda?date=' + day + '&vue=jour')
    await page.locator('.cancellation-match').click()
    await expect(page.locator('.free-slot')).toContainText('16:00')
    await noOverflow(page)
    await button(page, 'Proposer à la famille').click()
    await expect(page.locator('.chosen-offers')).toContainText('16:00')
    await button(page, 'Publier la proposition').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await phone.goto('/famille#' + link.key)
    await expect(phone.locator('.option-time')).toHaveCount(1)
    await noOverflow(phone)
    await phone.locator('.option-time').click()
    await button(phone, 'Confirmer la réservation').click()
    await expect(phone.locator('.family-appointment')).toContainText('Confirmé')
    const tasks: Task[] = await (await api.get(root + '/tasks')).json()
    expect(tasks[0].doneAt).toBeTruthy()
    const visits: Visit[] = await (await api.get(root + '/visits')).json()
    expect(visits).toHaveLength(2)
    expect(visits[1]).toMatchObject({
      day,
      minute: 960,
      length: 20,
      chair: 2,
      patientId: ids[1],
      status: 'confirmed',
    })
    await page.goto('/app/familles?vue=offers')
    await expect(page.locator('.offer-record')).toContainText('Réservée')
    await noOverflow(page)
  } finally {
    await other.close()
    await removeTestAccount(account)
  }
})
test('Deux propositions pour un même créneau ne créent qu’un rendez-vous et une seule fin de tâche', async ({
  baseURL,
}) => {
  const account = await register(baseURL!)
  const { api, root } = account
  const offers: { key: string; id: string; index: number }[] = []
  try {
    for (const name of ['Lou', 'Alix']) {
      const p = await (
        await api.post(root + '/patients', { data: { firstName: name, lastName: 'Exemple' } })
      ).json()
      const task = await (
        await api.post(root + '/tasks', {
          data: {
            patientId: p.id,
            category: 'Liste d’attente',
            title: 'Proposer un rendez-vous',
            dueOn: today(),
          },
        })
      ).json()
      const link = await (
        await api.post(root + '/families', { data: { patients: [{ id: p.id, alias: name }], days: 7 } })
      ).json()
      const slot = {
        kind: 'Contrôle',
        patientId: p.id,
        chair: 1,
        day: nextMonday(),
        minute: 600,
        length: 30,
      }
      const create = await api.post(root + '/offers', {
        data: {
          patientId: p.id,
          linkId: link.id,
          task: { id: task.id, version: task.version },
          hours: 24,
          choices: [slot, { ...slot, minute: 630 }],
        },
      })
      expect(create.status()).toBe(201)
      offers.push({ key: link.key, id: (await create.json()).id, index: 0 })
    }
    const results = await Promise.all(offers.map((data) => api.post('/api/family/choose', { data })))
    expect(results.map((r) => r.status()).sort()).toEqual([200, 409])
    const remaining = offers[results.findIndex((r) => r.status() === 409)]
    const data: FamilyView = await (
      await api.post('/api/family/view', { data: { key: remaining.key } })
    ).json()
    expect(data.offers[0].choices).toHaveLength(1)
    expect(data.offers[0].choices[0].index).toBe(1)
    const tasks: Task[] = await (await api.get(root + '/tasks')).json()
    expect(tasks.filter((t) => t.doneAt)).toHaveLength(1)
    const open = tasks.find((t) => !t.doneAt)!
    const slot = {
      kind: 'Contrôle',
      patientId: open.patientId,
      chair: 1,
      day: nextMonday(),
      minute: 660,
      length: 30,
    }
    const book = await api.post(root + '/visits', {
      data: { slot, task: { id: open.id, version: open.version } },
    })
    expect(book.status()).toBe(201)
    const view: FamilyView = await (
      await api.post('/api/family/view', { data: { key: remaining.key } })
    ).json()
    expect(view.offers).toHaveLength(0)
    expect(view.patients[0].visits[0].minute).toBe(660)
    expect(
      (
        await api.post(root + '/visits', {
          data: { slot: { ...slot, minute: 690 }, task: { id: open.id, version: open.version } },
        })
      ).status(),
    ).toBe(409)
    expect(await (await api.get(root + '/visits')).json()).toHaveLength(2)
  } finally {
    await removeTestAccount(account)
  }
})
