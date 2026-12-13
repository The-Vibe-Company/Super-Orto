import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'
import { button, connect, noOverflow, removeTestAccount, register } from './fixture'
import { now, formatDay } from '../shared/dates'
import type { Visit } from '../shared/planning'

const monday = now().startOf('week').plus({ weeks: 12 })
const from = monday.toISODate()!
const until = monday.plus({ days: 4 }).toISODate()!
test('Mois sur mobile, fermeture multi-fauteuil, réouverture et export discret', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/app/agenda')
    await button(page, 'Mois').click()
    await expect(page.locator('.month-day[aria-current=date] strong')).toContainText('10')
    await noOverflow(page)
    for (const [text, kind] of [
      ['Imprimer en PDF', 'pdf'],
      ['Télécharger le CSV', 'csv'],
      ['Télécharger le calendrier', 'ics'],
    ]) {
      await button(page, 'Exporter').click()
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: new RegExp(text) }).click(),
      ])
      expect(download.suggestedFilename()).toMatch(new RegExp(kind + '$'))
      const data = await readFile(await download.path())
      if (kind === 'pdf') expect((await PDFDocument.load(data)).getPageCount()).toBeGreaterThan(0)
      else {
        expect(data.toString()).not.toContain('Jade')
        expect(data.toString()).not.toContain('Contrôle')
        expect(data.toString()).toContain(kind === 'ics' ? 'CLASS:PRIVATE' : 'Rendez-vous')
      }
    }
    await button(page, 'Fermetures').click()
    await page.getByLabel('Motif de la fermeture').fill('Vacances du cabinet')
    await page.getByLabel('Du', { exact: true }).fill(from)
    await page.getByLabel('Au inclus').fill(until)
    await expect(page.locator('.closure-summary')).toContainText('10 plages')
    await button(page, 'Bloquer la période').click()
    await expect(page.locator('.cal-event')).toHaveCount(2)
    await expect(page.locator('.cal-event').first()).toContainText('Vacances du cabinet')
    await button(page, 'Mois').click()
    await expect(page.locator('.month-day.selected')).toContainText('Fermé')
    await page.locator('.month-day.selected').click()
    await button(page, 'Fermetures').click()
    await expect(page.locator('.closure-list')).toContainText(formatDay(from))
    await button(page, 'Libérer').click()
    await button(page, 'Libérer les plages').click()
    await expect(page.locator('.closure-list')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(page.locator('.cal-event')).toHaveCount(0)
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
test('Les fermetures sont atomiques et tiennent compte des modifications individuelles', async ({
  baseURL,
}) => {
  const account = await register(baseURL!)
  try {
    const { root, api } = account
    const visitUrl = root + '/visits'
    const closureUrl = root + '/closures'
    const data = {
      label: 'Travaux',
      weekdays: [1, 2, 3, 4, 5],
      chairs: [1, 2],
      start: 540,
      end: 1080,
      from,
      until,
    }
    const create = () => api.post(closureUrl, { data })
    const get = async (): Promise<Visit[]> => (await api.get(visitUrl)).json()
    const answers = await Promise.all([create(), create()])
    expect(answers.map((r) => r.status()).sort()).toEqual([201, 409])
    const entries = await get()
    expect(entries).toHaveLength(10)
    const { closureId } = entries[0]
    expect(closureId).toBeTruthy()
    const slot = {
      kind: 'Indisponibilité',
      day: until,
      chair: 2,
      minute: 630,
      length: 30,
      patientId: null,
      practitionerId: null,
    }
    const insert = () => api.post(visitUrl, { data: { slot } })
    expect((await insert()).status()).toBe(409)
    const { id, version } = entries[0]
    expect(
      (
        await api.put(visitUrl + '/' + id, {
          data: { version, slot: { ...slot, day: from, chair: 1, minute: 450 } },
        })
      ).status(),
    ).toBe(200)
    const release = (blocks: Visit[]) =>
      api.delete(closureUrl + '/' + closureId, {
        data: { blocks: blocks.map(({ id, version }) => ({ id, version })) },
      })
    expect((await release(entries)).status()).toBe(409)
    expect((await get()).filter((v) => v.status === 'scheduled')).toHaveLength(10)
    expect((await release(entries.slice(1))).status()).toBe(204)
    expect((await insert()).status()).toBe(201)
    expect((await create()).status()).toBe(409)
    expect((await get()).filter((v) => v.status === 'scheduled')).toHaveLength(2)
  } finally {
    await removeTestAccount(account)
  }
})
test('Placer trois contrôles après l’école le mercredi et détecter un conflit en fin de série', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    const { api, root } = account
    const wed = monday.plus({ days: 2 }).toISODate()!
    const last = monday.plus({ days: 2, weeks: 8 }).toISODate()!
    const input = {
      slot: {
        kind: 'Indisponibilité',
        day: last,
        chair: 1,
        minute: 960,
        length: 30,
        patientId: null,
        practitionerId: null,
      },
    }
    expect((await api.post(root + '/visits', { data: input })).status()).toBe(201)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/app/agenda?date=' + wed + '&vue=jour')
    await button(page, 'Nouveau rendez-vous').click()
    await page.getByLabel('Choisir un patient').fill('Jade')
    await page.locator('.picker-options button').first().click()
    await page.getByRole('combobox', { name: 'Motif', exact: true }).selectOption('Contrôle')
    await page.getByRole('combobox', { name: 'Répétition' }).selectOption('3')
    await page.locator('#visit-form input[type=time]').first().fill('16:00')
    await expect(page.getByRole('alert')).toContainText(formatDay(last))
    await button(page, 'Affiner').click()
    await button(page, 'Après l’école').click()
    for (const name of ['Lun', 'Mar', 'Jeu', 'Ven']) await button(page, name).click()
    await page.getByLabel(/Fauteuil 1 uniquement/).check()
    await expect(page.locator('.suggestions>div button').first()).toContainText('16:30')
    await page.locator('.suggestions>div button').first().click()
    await noOverflow(page)
    await button(page, 'Créer les 3 rendez-vous').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const result: Visit[] = await (await api.get(root + '/visits')).json()
    expect(result.filter((v) => v.day >= wed && v.patientId).map((v) => v.minute)).toEqual([
      990, 990, 990,
    ])
  } finally {
    await removeTestAccount(account)
  }
})
