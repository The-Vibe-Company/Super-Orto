import { test, expect } from '@playwright/test'
import { register, removeTestAccount } from './fixture'
test('Un dossier persiste après reconnexion et reste propre à son cabinet', async ({ baseURL }) => {
  const a = await register(baseURL!)
  const b = await register(baseURL!)
  try {
    expect(a.clinic).not.toBe(b.clinic)
    const created = await a.api.post(a.root + '/patients', {
      data: { firstName: 'Gaëlle', lastName: 'Exemple', stage: 'observation' },
    })
    expect(created.status()).toBe(201)
    const patient = await created.json()
    const detail = a.root + '/patients/' + patient.id
    expect((await (await b.api.get(b.root + '/patients')).json()).length).toBe(0)
    expect((await b.api.get(detail)).status()).toBe(404)
    expect((await b.api.get(b.root + '/patients/' + patient.id)).status()).toBe(404)
    expect(
      (
        await a.api.post(detail + '/notes', {
          data: { category: 'Séance', date: '2026-03-05', body: 'Exemple de note' },
        })
      ).status(),
    ).toBe(201)
    expect((await a.api.post('/api/auth/sign-out', { data: {} })).status()).toBe(200)
    expect((await a.api.get(detail)).status()).toBe(401)
    const { email, password } = a.user
    expect((await a.api.post('/api/auth/sign-in/email', { data: { email, password } })).status()).toBe(
      200,
    )
    const current = await (await a.api.get(detail)).json()
    expect(current.notes[0].body).toBe('Exemple de note')
    expect(current.patient.firstName).toBe('Gaëlle')
    const edit = {
      version: 1,
      profile: { firstName: 'Gaëlle', lastName: 'Exemple', stage: 'active', phone: '06 39 98 00 05' },
    }
    expect((await a.api.put(detail, { data: edit })).status()).toBe(200)
    expect((await a.api.put(detail, { data: edit })).status()).toBe(409)
    expect(
      (await a.api.patch(detail + '/archive', { data: { version: 2, archived: true } })).status(),
    ).toBe(200)
    expect(
      (await a.api.patch(detail + '/archive', { data: { version: 3, archived: false } })).status(),
    ).toBe(200)
  } finally {
    await Promise.all([removeTestAccount(a), removeTestAccount(b)])
  }
})
