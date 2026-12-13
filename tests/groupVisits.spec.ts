import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { now } from '../shared/dates'
import { button, connect, noOverflow, register, removeTestAccount } from './fixture'
import type { Visit } from '../shared/planning'
import type { Household } from '../shared/households'
import type { GroupRequest } from '../shared/groupVisits'

test('Planifier une fratrie à la suite, inverser les passages, télécharger le calendrier et ouvrir le partage', async ({
  baseURL,
  page,
}, info) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.setViewportSize({ width: 1440, height: 1010 })
    await page.goto('/app/familles?vue=homes')
    await button(page, 'Planifier ensemble').click()
    await expect(button(page, 'En parallèle')).toBeDisabled()
    await expect(page.getByRole('combobox', { name: 'Horaire', exact: true })).toHaveValue('late')
    await button(page, 'Avancer Zoé Martin').click()
    await page.getByLabel('Motif de Jade Martin').selectOption('Empreintes')
    await expect(page.getByLabel('Durée pour Jade Martin')).toHaveValue('30')
    await page.getByLabel('Durée pour Zoé Martin').selectOption('25')
    await page.locator('.siblings-times button').first().click()
    const preview = page.locator('.siblings-summary>div')
    await expect(preview.first()).toContainText('Zoé Martin')
    await expect(preview.last()).toContainText('Jade Martin')
    await expect(page.locator('.siblings-total')).toContainText('55 min')
    await page.screenshot({ path: info.outputPath('fratrie.png') })
    for (const width of [320, 390, 780]) {
      await page.setViewportSize({ width, height: 820 })
      await noOverflow(page)
      const content = page.locator('.modal-body')
      expect(await content.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    }
    await page.setViewportSize({ width: 390, height: 820 })
    const response = page.waitForResponse(
      (r) =>
        r.url().includes('/households/') &&
        r.url().endsWith('/visits') &&
        r.request().method() === 'POST',
    )
    await button(page, 'Réserver les 2 rendez-vous').click()
    const r = await response
    expect(r.status()).toBe(201)
    const group: Visit[] = await r.json()
    expect(group[0].minute).toBeGreaterThanOrEqual(960)
    expect(group[1].minute).toBe(group[0].minute + 25)
    expect(group[1].length).toBe(30)
    expect(group[0].chair).toBe(group[1].chair)
    expect(group[0].practitionerId).toBeTruthy()
    expect(group[0].practitionerId).toBe(group[1].practitionerId)
    const dl = page.waitForEvent('download')
    await button(page, 'Calendrier sans les noms (.ics)').click()
    const ics = await readFile(await (await dl).path(), 'utf8')
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2)
    expect(ics).not.toMatch(/Martin|Zoé|Jade|Empreintes/)
    await page.getByRole('dialog').getByRole('button', { name: 'Partager l’agenda' }).click()
    await expect(page.getByLabel('Nom visible par la famille')).toHaveCount(2)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  } finally {
    await removeTestAccount(account)
  }
})

test('Un conflit sur le deuxième passage annule le premier et une seule réservation simultanée est acceptée', async ({
  baseURL,
}) => {
  const account = await register(baseURL!)
  try {
    const { api, root } = account
    const practitionerId = (await (await api.get('/api/me')).json()).user.id
    const ids: string[] = []
    for (const firstName of ['Lou', 'Noa', 'Paul'])
      ids.push(
        (await (await api.post(root + '/patients', { data: { firstName, lastName: 'Fictif' } })).json())
          .id,
      )
    const home: Household = await (
      await api.post(root + '/households', { data: { label: 'Un foyer', patientIds: ids.slice(0, 2) } })
    ).json()
    const day = now().startOf('week').plus({ weeks: 3 }).toISODate()!
    const request: GroupRequest = {
      version: home.version,
      mode: 'consecutive',
      slots: home.patientIds.map((patientId, i) => ({
        kind: 'Contrôle',
        length: 30,
        day,
        minute: 540 + 30 * i,
        patientId,
        practitionerId,
        chair: 1,
        remark: '',
      })),
    }
    const book = (data = request) => api.post(root + '/households/' + home.id + '/visits', { data })
    const visits = async (): Promise<Visit[]> => (await api.get(root + '/visits')).json()
    expect(
      (
        await book({ ...request, slots: [request.slots[0], { ...request.slots[1], patientId: ids[2] }] })
      ).status(),
    ).toBe(422)
    expect(
      (
        await book({ ...request, slots: request.slots.map((s) => ({ ...s, minute: s.minute + 175 })) })
      ).status(),
    ).toBe(409)
    expect(
      (await book({ ...request, slots: request.slots.map((s) => ({ ...s, chair: 4 })) })).status(),
    ).toBe(409)
    expect(await visits()).toHaveLength(0)
    const blocker = await api.post(root + '/visits', {
      data: {
        slot: { kind: 'Indisponibilité', minute: 575, day, chair: 1, length: 60, patientId: null },
      },
    })
    expect(blocker.status()).toBe(201)
    expect((await book()).status()).toBe(409)
    expect(await visits()).toHaveLength(1)
    const slot = { ...request, slots: request.slots.map((s) => ({ ...s, chair: 2 })) }
    const results = await Promise.all([book(slot), book(slot)])
    expect(results.map((r) => r.status()).sort()).toEqual([201, 409])
    expect(await visits()).toHaveLength(3)
  } finally {
    await removeTestAccount(account)
  }
})
