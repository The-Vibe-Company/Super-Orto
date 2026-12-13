import { test, expect } from '@playwright/test'
import { now } from '../shared/dates'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { regularWeek } from '../shared/hours'
import type { Clinic } from '../shared/models'
import type { Visit } from '../shared/planning'

test('Horaires par jour, rendez-vous à préserver et demi-heures partielles dans l’agenda', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!)
  const { root, api } = account
  try {
    const { name, version, settings }: Clinic = await (await api.get(root)).json()
    const { id } = await (
      await api.post(root + '/patients', { data: { firstName: 'Lou', lastName: 'Exemple' } })
    ).json()
    const day = now().startOf('week').plus({ weeks: 3 }).toISODate()!
    const [visit]: Visit[] = await (
      await api.post(root + '/visits', {
        data: { slot: { patientId: id, day, minute: 550, length: 20, chair: 1, kind: 'Contrôle' } },
      })
    ).json()
    const week = regularWeek(settings)
    week[0] = [{ start: 615, end: 700 }, week[0][1]]
    const data = { name, version, settings: { ...settings, week } }
    expect((await api.patch(root, { data })).status()).toBe(409)
    expect(
      (
        await api.patch(root, {
          data: { ...data, preserve: [{ id: visit.id, version: visit.version + 1 }] },
        })
      ).status(),
    ).toBe(409)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/app/horaires')
    await page.getByLabel('Lundi · Début 1').fill('10:15')
    await page.getByLabel('Lundi · Fin 1').fill('11:40')
    await expect(page.locator('.hours-outside h3')).toContainText(
      '1 rendez-vous passerait hors horaires',
    )
    await expect(button(page, 'Enregistrer les horaires')).toBeDisabled()
    await noOverflow(page)
    await button(page, 'Copier').click()
    await page.getByRole('checkbox', { name: /^Mardi/ }).check()
    await button(page, 'Appliquer à 1 jour').click()
    await expect(page.getByRole('button', { name: /^Mardi/ })).toHaveAccessibleDescription(/^10:15/)
    await page.getByRole('button', { name: /^Dimanche/ }).click()
    await page.getByLabel('Dimanche · Ouvert').check()
    await page.getByLabel('Dimanche · Début 1').fill('08:15')
    await button(page, 'Supprimer la plage 2').click()
    await page.getByRole('checkbox', { name: /Je conserve ce rendez-vous/ }).check()
    await button(page, 'Enregistrer les horaires').click()
    await expect(page.getByText('Horaires du cabinet enregistrés')).toBeVisible()
    const update: Clinic = await (await api.get(root)).json()
    expect(update.settings.week![1]).toEqual(week[0])
    expect(update.settings.workdays).toEqual([1, 2, 3, 4, 5, 7])
    expect(update.settings.open).toBe(8)
    expect(update.settings.lunch).toBe(false)
    expect((await api.patch(root, { data })).status()).toBe(409)
    const [saved] = await (await api.get(root + '/visits')).json()
    expect(saved).toEqual(visit)
    await page.setViewportSize({ width: 1440, height: 960 })
    await page.reload()
    await expect(page.getByLabel('Lundi · Début 1')).toHaveValue('10:15')
    await noOverflow(page)
    await page.goto('/app/agenda?date=' + day + '&vue=jour')
    await expect(page.locator('.cal-break').first()).toBeAttached()
    await expect(
      page.getByRole('button', { name: /Réserver le .* à 10:15 au fauteuil 2/ }),
    ).toBeAttached()
    await expect(page.locator('.cal-event').first()).toContainText('Lou')
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
