import { expect, test } from '@playwright/test'
import { button, register, removeTestAccount, noOverflow } from './fixture'
import { today } from '../shared/dates'
import type { Visit } from '../shared/planning'

test.skip(!process.env.SO_MAIL_SPOOL, 'Exécution avec le serveur local à 10 h.')
test('Un parent peut annoncer une arrivée au bon moment si le cabinet le permet', async ({
  baseURL,
  page,
}) => {
  const account = await register(baseURL!)
  const { api, root } = account
  try {
    const { id: patientId } = await (
      await api.post(root + '/patients', { data: { firstName: 'Léo', lastName: 'Exemple' } })
    ).json()
    async function create(minute: number): Promise<Visit> {
      const res = await api.post(root + '/visits', {
        data: {
          slot: {
            kind: 'Premier bilan',
            patientId,
            practitionerId: null,
            day: today(),
            minute,
            length: 30,
            chair: 1,
          },
        },
      })
      expect(res.status()).toBe(201)
      return (await res.json())[0]
    }
    const v = await create(590),
      later = await create(740)
    const { key } = await (
      await api.post(root + '/families', {
        data: { patients: [{ id: patientId, alias: 'Enfant 1' }], days: 1 },
      })
    ).json()
    const arrive = (v: Visit) =>
      api.post('/api/family/arrive', { data: { key, id: v.id, version: v.version } })
    expect((await arrive(v)).status()).toBe(409)
    const { name, settings, version } = await (await api.get(root)).json()
    expect(
      (
        await api.patch(root, { data: { name, version, settings: { ...settings, allowCheckIn: true } } })
      ).status(),
    ).toBe(200)
    expect((await arrive(later)).status()).toBe(409)
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/famille#' + key)
    await button(page, 'Signaler mon arrivée').click()
    await button(page, 'Oui, je suis sur place').click()
    await expect(page.locator('.family-number')).toContainText('A01')
    await noOverflow(page)
    const [present] = await (await api.get(root + '/visits')).json()
    expect(present).toMatchObject({ ticket: 1, status: 'waiting', familyArrival: true })
    expect((await arrive(v)).status()).toBe(409)
    expect(
      (
        await api.post(root + '/visits/' + v.id + '/call', {
          data: { active: true, version: present.version },
        })
      ).status(),
    ).toBe(200)
    await expect(page.locator('.family-number')).toContainText('Rejoignez le fauteuil 1', {
      timeout: 8000,
    })
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
