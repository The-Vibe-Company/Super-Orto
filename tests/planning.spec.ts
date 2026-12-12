import { test, expect } from '@playwright/test'
import { register, removeTestAccount } from './fixture'
import { today } from '../shared/dates'

test('Créneaux concurrents, séries, accueil et tâches', async ({ baseURL }) => {
  const account = await register(baseURL!)
  const { api, root } = account
  try {
    const patients = await Promise.all(
      ['Lou', 'Tom'].map(async (firstName) =>
        (await api.post(root + '/patients', { data: { firstName, lastName: 'Exemple' } })).json(),
      ),
    )
    const day = today()
    const slot = { kind: 'Contrôle', minute: 610, length: 30, chair: 1, day, patientId: patients[0].id }
    const requests = await Promise.all(
      patients.map((p) => api.post(root + '/visits', { data: { slot: { ...slot, patientId: p.id } } })),
    )
    expect(requests.map((r) => r.status()).sort()).toEqual([201, 409])
    const [visit] = await requests.find((r) => r.status() === 201)!.json()
    expect(
      (
        await api.post(root + '/visits', {
          data: { slot: { ...slot, chair: 2, patientId: visit.patientId } },
        })
      ).status(),
    ).toBe(409)
    const series = await api.post(root + '/visits', {
      data: { slot: { ...slot, minute: 640 }, count: 3, interval: 4 },
    })
    expect(series.status()).toBe(201)
    expect(await series.json()).toHaveLength(3)
    const statusPath = root + '/visits/' + visit.id + '/status'
    for (const [i, status] of ['waiting', 'seated', 'done'].entries()) {
      const change = await api.patch(statusPath, { data: { status, version: i + 1 } })
      expect(change.status()).toBe(200)
      expect((await change.json()).status).toBe(status)
    }
    const task = await api.post(root + '/tasks', {
      data: { title: 'Exemple', dueOn: day, patientId: visit.patientId },
    })
    expect(task.status()).toBe(201)
    const { id } = await task.json()
    expect((await api.patch(root + '/tasks/' + id, { data: { version: 1, done: true } })).status()).toBe(
      200,
    )
    expect((await (await api.get(root + '/tasks')).json())[0].doneAt).toBeTruthy()
  } finally {
    await removeTestAccount(account)
  }
})

test('Les exemples sont facultatifs, isolés et réversibles', async ({ baseURL }) => {
  const account = await register(baseURL!)
  const { api, root } = account
  try {
    await api.post(root + '/patients', { data: { firstName: 'Exemple', lastName: 'Personnel' } })
    expect((await api.post(root + '/examples', { data: {} })).status()).toBe(201)
    expect(await (await api.get(root + '/patients')).json()).toHaveLength(17)
    expect((await api.post(root + '/examples', { data: {} })).status()).toBe(409)
    expect((await api.delete(root + '/examples', { data: {} })).status()).toBe(200)
    expect(await (await api.get(root + '/patients')).json()).toHaveLength(1)
    expect(await (await api.get(root + '/tasks')).json()).toHaveLength(0)
    expect(await (await api.get(root + '/visits')).json()).toHaveLength(0)
  } finally {
    await removeTestAccount(account)
  }
})
