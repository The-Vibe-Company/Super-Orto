import { test, expect } from '@playwright/test'
import { button, connect, noOverflow, register, removeTestAccount } from './fixture'
import { today } from '../shared/dates'
import type { Briefing } from '../shared/briefing'
import type { Visit } from '../shared/planning'
import { summarize, type Ledger } from '../shared/finance'

test('Le briefing rapproche les échéances et le laboratoire, suit la relecture et imprime la journée', async ({
  baseURL,
  page,
}, info) => {
  const account = await connect(page, baseURL!, true)
  try {
    const { api, root } = account
    const list: Briefing[] = await (await api.get(root + '/briefing?date=' + today())).json()
    const visits: Visit[] = await (await api.get(root + '/visits')).json()
    const ledger: Ledger = await (await api.get(root + '/finance')).json()
    expect(list.length).toBe(10)
    const { lines } = summarize(ledger)
    for (const entry of list) {
      const patientId = visits.find((v) => v.id === entry.id)!.patientId
      expect(entry.due).toBe(
        lines.filter((l) => l.quote.patientId === patientId).reduce((n, l) => n + l.due, 0),
      )
    }
    await page.goto('/app/aujourdhui')
    await page.getByRole('link', { name: 'Briefing', exact: true }).click()
    await expect(page.locator('.brief-roster button')).toHaveCount(10)
    await page.locator('.brief-roster button', { hasText: 'Alice Petit' }).click()
    await expect(page.locator('.brief-file')).toContainText('Réception à vérifier')
    await button(page, 'Marquer comme relu').click()
    await expect(page.locator('.brief-progress strong')).toContainText('1 / 10')
    await expect(page.locator('.brief-file')).not.toContainText('Alice Petit')
    await page.reload()
    await page.getByRole('button', { name: /^Relus/ }).click()
    await expect(page.locator('.brief-roster button')).toHaveCount(1)
    await expect(page.locator('.brief-file')).toContainText('Relu par')
    const event = page.waitForEvent('download')
    await button(page, 'Feuille du jour').click()
    await (await event).saveAs(info.outputPath('briefing.pdf'))
    await page.setViewportSize({ width: 320, height: 780 })
    await button(page, 'Remettre à relire').click()
    await expect(page.locator('.brief-progress strong')).toContainText('0 / 10')
    await button(page, 'Tous les rendez-vous').click()
    await noOverflow(page)
    await page.locator('.brief-roster button', { hasText: 'Alice Petit' }).click()
    await button(page, 'Fiche suivante').click()
    await expect(page.locator('.brief-roster [aria-pressed=true]')).toBeInViewport({ ratio: 0.88 })
    await page.getByRole('button', { name: /Prochaine journée/ }).click()
    await expect(page.getByLabel('Date du briefing')).not.toHaveValue(today())
    await expect(page.locator('.brief-file')).toBeVisible()
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})

test('Un déplacement efface la relecture. Une confirmation la conserve. Une modification concurrente échoue.', async ({
  baseURL,
}) => {
  const account = await register(baseURL!)
  const { api, root } = account
  const read = async (): Promise<Briefing> =>
    (await (await api.get(root + '/briefing?date=' + today())).json())[0]
  try {
    const patient = await (
      await api.post(root + '/patients', { data: { firstName: 'Clément', lastName: 'Exemple' } })
    ).json()
    const slot = {
      kind: 'Contrôle',
      minute: 640,
      length: 20,
      chair: 1,
      day: today(),
      patientId: patient.id,
    }
    const [v] = await (await api.post(root + '/visits', { data: { slot } })).json()
    const path = root + '/visits/' + v.id
    const mark = (version: number, visitVersion: number) =>
      api.put(path + '/briefing', { data: { version, visitVersion, reviewed: true } })
    const together = await Promise.all([mark(0, 1), mark(0, 1)])
    expect(together.map((r) => r.status()).sort()).toEqual([200, 409])
    expect((await read()).reviewedAt).toBeTruthy()
    expect(
      (await api.patch(path + '/status', { data: { version: 1, status: 'confirmed' } })).status(),
    ).toBe(200)
    expect((await read()).reviewedAt).toBeTruthy()
    expect(
      (await api.put(path, { data: { slot: { ...slot, minute: 700 }, version: 2 } })).status(),
    ).toBe(200)
    expect(await read()).toMatchObject({ version: 2, visitVersion: 3, reviewedAt: null })
    expect((await mark(2, 2)).status()).toBe(409)
    expect((await mark(2, 3)).status()).toBe(200)
    expect(
      (await api.patch(path + '/status', { data: { version: 3, status: 'cancelled' } })).status(),
    ).toBe(200)
    expect(await read()).toBeUndefined()
    expect((await mark(4, 4)).status()).toBe(409)
  } finally {
    await removeTestAccount(account)
  }
})
