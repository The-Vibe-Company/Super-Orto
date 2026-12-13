import { test, expect } from '@playwright/test'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { now, today } from '../shared/dates'
import { recalls, type Visit } from '../shared/planning'
import type { PatientSummary } from '../shared/models'

test('Le secrétariat réserve un rappel, consigne le message et peut réactiver le dossier', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    const { api, root } = account
    await page.setViewportSize({ width: 320, height: 800 })
    await page.goto('/app/taches?vue=recall')
    const cases = page.locator('.call-item')
    await expect(cases).toHaveCount(4)
    const max = cases.filter({ hasText: 'Max Noël' })
    await max.getByRole('button', { name: 'Prendre', exact: true }).click()
    await expect(page.locator('.call-claim')).toContainText('Vous')
    await page.keyboard.press('Escape')
    await expect(max).toContainText('Reprendre')
    await page.reload()
    await max.getByRole('button', { name: 'Reprendre' }).click()
    await page.getByLabel('Résultat de l’appel').selectOption({ label: 'Message laissé' })
    await page.getByLabel('Note pour l’équipe').fill('Recontacter le soir.')
    await page.getByLabel('Reporter la relance').check()
    await button(page, '+ 3 j').click()
    await expect(page.getByLabel('Date de rappel')).toHaveValue(now().plus({ days: 3 }).toISODate()!)
    await noOverflow(page)
    await button(page, 'Enregistrer l’appel').click()
    await expect(cases).toHaveCount(3)
    expect(await (await api.get(root + '/calls/active')).json()).toEqual([])
    await page.getByRole('button', { name: /Reportés/ }).click()
    await expect(cases).toHaveCount(1)
    await expect(max).toContainText('Message laissé')
    await noOverflow(page)
    await max.getByRole('link').click()
    await page.getByRole('button', { name: /Journal d’appels/ }).click()
    await expect(page.locator('.calls-log')).toContainText('Recontacter le soir.')
    await button(page, 'Réactiver le rappel').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.goto('/app/taches?vue=recall')
    await expect(cases).toHaveCount(4)
    await max.getByRole('button', { name: /Journal d’appels/ }).click()
    await expect(page.locator('.calls-log article')).toHaveCount(2)
    await expect(page.locator('.calls-log article').first()).toContainText('Relance réactivée')
    await button(page, 'Prendre en charge').click()
    await button(page, 'Libérer').click()
    await expect(max).toContainText('Prendre')
  } finally {
    await removeTestAccount(account)
  }
})

test('Un rendez-vous remplace un report. S’il est annulé le rappel revient, sans doublon.', async ({
  baseURL,
  page,
}) => {
  const a = await connect(page, baseURL!, true)
  try {
    const { api, root } = a
    const patients = async (): Promise<PatientSummary[]> => (await api.get(root + '/patients')).json()
    const visits = async (): Promise<Visit[]> => (await api.get(root + '/visits')).json()
    const person = (await patients()).find((p) => p.firstName === 'Lina')!
    const path = root + '/patients/' + person.id + '/calls'
    const data = {
      outcome: 'callback',
      target: 'guardian',
      previous: null,
      resumeOn: now().plus({ days: 7 }).toISODate()!,
    }
    expect((await api.post(path, { data: { ...data, resumeOn: today() } })).status()).toBe(422)
    const both = await Promise.all([api.post(path, { data }), api.post(path, { data })])
    expect(both.map((r) => r.status()).sort()).toEqual([201, 409])
    const last = (await patients()).find((p) => p.id === person.id)!
    expect(last.lastCall?.resumeOn).toBe(data.resumeOn)
    expect(recalls([last], await visits())).toHaveLength(0)
    const slot = {
      kind: 'Contrôle',
      minute: 1220,
      length: 20,
      chair: 1,
      day: now().plus({ days: 6 }).toISODate()!,
      patientId: person.id,
    }
    const [v] = await (await api.post(root + '/visits', { data: { slot } })).json()
    expect((await api.post(path, { data: { ...data, previous: last.lastCall!.id } })).status()).toBe(409)
    expect(recalls(await patients(), await visits()).some((r) => r.patient.id === person.id)).toBe(false)
    expect(
      (
        await api.patch(root + '/visits/' + v.id + '/status', {
          data: { status: 'cancelled', version: v.version },
        })
      ).status(),
    ).toBe(200)
    expect(
      recalls(await patients(), await visits()).filter((r) => r.patient.id === person.id),
    ).toHaveLength(1)
    expect(await (await api.get(path)).json()).toHaveLength(1)
  } finally {
    await removeTestAccount(a)
  }
})
