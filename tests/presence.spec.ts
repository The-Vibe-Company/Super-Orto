import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'
import { button, connect, noOverflow, register, removeTestAccount } from './fixture'
import { now } from '../shared/dates'
import type { Clinic } from '../shared/models'
import type { BookingPage, PublicDesk } from '../shared/booking'
import type { Visit } from '../shared/planning'

test('Présences sur mobile, conservation explicite, agenda individuel et éditions de la semaine', async ({
  page,
  baseURL,
}, info) => {
  const account = await connect(page, baseURL!)
  const { root, api } = account
  try {
    const c: Clinic = await (await api.get(root)).json(),
      userId = c.members[0].id
    const { id } = await (
      await api.post(root + '/patients', { data: { firstName: 'Léo', lastName: 'Exemple' } })
    ).json()
    const day = now().startOf('week').plus({ weeks: 1 }).toISODate()!
    const sample = {
      patientId: id,
      practitionerId: userId,
      kind: 'Contrôle',
      minute: 870,
      length: 20,
      day,
      chair: 1,
    }
    const [existing]: Visit[] = await (
      await api.post(root + '/visits', { data: { slot: sample } })
    ).json()
    const path = root + '/work-schedules'
    const schedule = {
      week: null,
      absences: [{ id: randomUUID(), from: day, until: day, start: 855, end: 1080 }],
    }
    expect((await api.put(path, { data: { userId, schedule, version: c.version } })).status()).toBe(409)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/app/horaires')
    await page.getByRole('link', { name: 'Présences de l’équipe' }).click()
    await expect(page.locator('.roster-person strong')).toHaveText('35 h')
    await noOverflow(page)
    await page.getByRole('link', { name: /Voir les horaires de/ }).click()
    await button(page, 'Personnaliser').click()
    await page.getByLabel('Lundi · Début 1').fill('09:30')
    await button(page, 'Ajouter une absence').click()
    const modal = page.getByRole('dialog')
    await modal.getByLabel('Du', { exact: true }).fill(day)
    await expect(modal.getByLabel('Au inclus')).toHaveValue(day)
    await modal.getByLabel('Journée entière').uncheck()
    await modal.getByLabel('De', { exact: true }).fill('14:15')
    await modal.getByLabel('À', { exact: true }).fill('18:00')
    await noOverflow(page)
    await button(page, 'Ajouter au planning').click()
    await button(page, 'Vérifier 1 rendez-vous').click()
    await expect(button(page, 'Enregistrer les présences')).toBeDisabled()
    await page.getByRole('checkbox', { name: /Je conserve ce rendez-vous/ }).check()
    await button(page, 'Enregistrer les présences').click()
    await expect(page.getByText('Présences enregistrées')).toBeVisible()
    await noOverflow(page)
    const updated: Clinic = await (await api.get(root)).json()
    expect(updated.settings.staff![0].week![0][0].start).toBe(570)
    expect(updated.settings.staff![0].absences[0].start).toBe(855)
    expect((await api.put(path, { data: { userId, schedule, version: c.version } })).status()).toBe(409)
    expect(await (await api.get(root + '/visits')).json()).toEqual([existing])
    await page.getByRole('link', { name: 'Toute l’équipe' }).click()
    await button(page, 'Semaine suivante').click()
    await expect(page.locator('.roster-person strong')).toHaveText('30 h 45')
    await expect(page.locator('.roster-day.away')).toContainText('Absence partielle')
    await page.setViewportSize({ width: 1440, height: 960 })
    await noOverflow(page)
    const [pdf] = await Promise.all([
      page.waitForEvent('download'),
      button(page, 'Planning PDF').click(),
    ])
    await pdf.saveAs(info.outputPath('presences.pdf'))
    expect((await PDFDocument.load(await readFile(await pdf.path()))).getPageCount()).toBe(1)
    const [csv] = await Promise.all([page.waitForEvent('download'), button(page, 'Export CSV').click()])
    const rows = await readFile(await csv.path(), 'utf8')
    expect(rows).toContain('14:15 – 18:00')
    expect(rows).not.toContain('Léo')
    await page.goto('/app/agenda?date=' + day + '&vue=jour&par=praticien')
    await expect(page.locator('.cal-col').first().locator('.cal-break')).toHaveCount(1)
    await expect(page.locator('.cal-col').last().locator('.cal-break')).toHaveCount(0)
    await page
      .locator('.cal-col')
      .first()
      .getByRole('button', { name: /à 15:30/ })
      .click()
    await expect(page.getByRole('alert')).toContainText('Absence du praticien')
    await expect(page.locator('button[form=visit-form]')).toBeDisabled()
  } finally {
    await removeTestAccount(account)
  }
})
test('Une absence retire les offres publiques et bloque toute une série sans immobiliser le fauteuil', async ({
  baseURL,
}) => {
  const account = await register(baseURL!)
  const { root, api } = account
  try {
    const c: Clinic = await (await api.get(root)).json(),
      userId = c.members[0].id
    const { id } = await (
      await api.post(root + '/patients', { data: { firstName: 'Joe', lastName: 'Exemple' } })
    ).json()
    const config: BookingPage = await (
      await api.put(root + '/booking', {
        data: {
          version: 0,
          published: true,
          settings: {
            label: 'Cabinet fictif',
            length: 30,
            chair: 1,
            practitionerId: userId,
            delay: 1,
            horizon: 35,
            weekdays: [1],
            window: 'day',
          },
        },
      })
    ).json()
    const path = '/api/booking/open/' + config.slug
    const before: PublicDesk = await (await api.get(path)).json()
    const { day, minute } = before.slots.find((s) => s.day !== before.slots[0].day)!
    const schedule = {
      week: null,
      absences: [{ id: randomUUID(), from: day, until: day, start: 360, end: 1320 }],
    }
    expect(
      (
        await api.put(root + '/work-schedules', { data: { userId, version: c.version, schedule } })
      ).status(),
    ).toBe(200)
    const after: PublicDesk = await (await api.get(path)).json()
    expect(after.slots.some((s) => s.day === day)).toBe(false)
    expect(after.slots.some((s) => s.day === before.slots[0].day)).toBe(true)
    expect(JSON.stringify(after)).not.toContain(userId)
    expect(JSON.stringify(after)).not.toContain(schedule.absences[0].id)
    const applicant = { firstName: 'Lou', lastName: 'Exemple', email: 'lou@example.com' }
    expect(
      (
        await api.post(path, {
          data: { day, minute, version: config.version, applicant, fictional: true },
        })
      ).status(),
    ).toBe(409)
    const slot = {
      kind: 'Contrôle',
      chair: 1,
      practitionerId: userId,
      minute,
      length: 20,
      day,
      patientId: id,
    }
    expect(
      (
        await api.post(root + '/visits', {
          data: { slot: { ...slot, day: before.slots[0].day }, count: 3, interval: 1 },
        })
      ).status(),
    ).toBe(409)
    expect(await (await api.get(root + '/visits')).json()).toHaveLength(0)
    expect((await api.post(root + '/visits', { data: { slot } })).status()).toBe(409)
    const [visit]: Visit[] = await (
      await api.post(root + '/visits', { data: { slot: { ...slot, practitionerId: null } } })
    ).json()
    expect(
      (await api.put(root + '/visits/' + visit.id, { data: { version: visit.version, slot } })).status(),
    ).toBe(409)
    const latest: Clinic = await (await api.get(root)).json()
    expect(
      (
        await api.patch(root, {
          data: {
            version: latest.version,
            name: c.name,
            settings: { ...latest.settings, address: 'Cabinet fictif', staff: [] },
          },
        })
      ).status(),
    ).toBe(200)
    expect((await (await api.get(root)).json()).settings.staff).toEqual([{ ...schedule, userId }])
    const current: Clinic = await (await api.get(root)).json()
    const clear = { userId, version: current.version, schedule: { week: null, absences: [] } }
    expect((await api.put(root + '/work-schedules', { data: clear })).status()).toBe(200)
    expect((await (await api.get(root)).json()).settings.staff).toBeUndefined()
    const again: PublicDesk = await (await api.get(path)).json()
    expect(again.slots.some((s) => s.day === day)).toBe(true)
  } finally {
    await removeTestAccount(account)
  }
})
