import { test, expect, type Page } from '@playwright/test'
import { connect, button, removeTestAccount, noOverflow } from './fixture'
import { now, today } from '../shared/dates'
import type { Task, Visit } from '../shared/planning'
import type { CreatedLink } from '../shared/family'
import type { VisitOffer } from '../shared/offers'

const start = () => now().plus({ weeks: 2 }).startOf('week')
const cell = (page: Page, x: number, h: number) => page.locator('[data-cell="' + x + '-' + h + '"]')
const field = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true })
const time = (page: Page, value: string) =>
  page.locator('.vacancy-hours').getByRole('button', { name: value })

test('Un créneau choisi reste lié au patient et au fauteuil malgré une réservation sur un autre poste', async ({
  baseURL,
  page,
  browser,
}) => {
  const account = await connect(page, baseURL!)
  const { root, api } = account
  const context = await browser.newContext({
    baseURL,
    storageState: await api.storageState(),
    viewport: { width: 1180, height: 890 },
    locale: 'fr-FR',
    reducedMotion: 'reduce',
  })
  const second = await context.newPage()
  const day = start().toISODate()!,
    errors: string[] = []
  try {
    for (const window of [page, second]) window.on('pageerror', (e) => errors.push(e.message))
    for (const name of ['Célia', 'Hugo'])
      expect(
        (await api.post(root + '/patients', { data: { firstName: name, lastName: 'Fictif' } })).status(),
      ).toBe(201)
    await page.setViewportSize({ width: 1440, height: 970 })
    await page.goto('/app/agenda?date=' + day + '&vue=jour')
    await page.getByRole('link', { name: 'Disponibilités' }).click()
    await expect(button(page, 'Actualiser le cabinet · En direct')).toBeVisible()
    await expect(cell(page, 0, 9)).toHaveAttribute('aria-pressed', 'true')
    await cell(page, 0, 9).focus()
    await page.keyboard.press('ArrowRight')
    await expect(cell(page, 1, 9)).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(cell(page, 1, 10)).toBeFocused()
    await page.keyboard.press('End')
    await expect(cell(page, 4, 17)).toBeFocused()
    await page.keyboard.press('Home')
    await expect(cell(page, 0, 9)).toBeFocused()
    await field(page, 'Motif').selectOption('Premier bilan')
    await expect(field(page, 'Durée')).toHaveValue('45')
    await field(page, 'Fauteuil').selectOption('2')
    await button(page, 'Après 16 h').click()
    await expect(cell(page, 1, 14)).toHaveCount(0)
    await time(page, '16:30').click()
    await button(page, 'Choisir un patient pour proposer').click()
    await page.getByRole('button', { name: /Célia Fictif/ }).click()
    await expect(page.locator('.vacancy-banner')).toContainText('16:30')
    await button(page, 'Retenir').click()
    await expect(page.locator('.vacancy-item')).toContainText('16:30')
    await second.goto('/app/disponibilites?date=' + day)
    await button(second, 'Après 16 h').click()
    await time(second, '16:30').click()
    await field(second, 'Praticien et fauteuil disponibles').selectOption('1')
    await button(second, 'Planifier ce rendez-vous').click()
    await second.getByRole('button', { name: /Hugo Fictif/ }).click()
    await button(second, 'Planifier').click()
    await expect(second.locator('.vacancy-saved')).toContainText('16:30')
    await expect(page.getByText('Créneau indisponible', { exact: true })).toBeVisible({ timeout: 9500 })
    await expect(page.locator('.vacancy-item')).toContainText('Plus disponible')
    await expect(button(page, 'Proposer cet horaire')).toBeDisabled()
    await expect(button(page, 'Planifier ce rendez-vous')).toHaveCount(0)
    await button(page, 'Voir le prochain créneau').click()
    await expect(page.locator('.vacancy-banner')).toContainText('16:50')
    await page.locator('.vacancy-item button').click()
    await button(page, 'Planifier ce rendez-vous').click()
    const form = page.locator('#visit-form')
    await expect(form.locator('.picked')).toContainText('Célia')
    await expect(form.getByRole('combobox', { name: 'Fauteuil', exact: true })).toHaveValue('2')
    await expect(form.locator('input[type=time]')).toHaveValue('16:50')
    await button(page, 'Planifier').click()
    await expect(page.locator('.vacancy-saved')).toContainText('16:50')
    const visits: Visit[] = await (await api.get(root + '/visits')).json()
    expect(visits).toHaveLength(2)
    expect(visits[1]).toMatchObject({ kind: 'Premier bilan', day, minute: 1010, chair: 2, length: 45 })
    await noOverflow(page)
    expect(errors).toEqual([])
  } finally {
    await context.close()
    await removeTestAccount(account)
  }
})

test('Une famille reçoit trois horaires compatibles et choisit sur son téléphone', async ({
  baseURL,
  page,
  browser,
}) => {
  const account = await connect(page, baseURL!)
  const { root, api } = account
  const phone = await browser.newContext({
    baseURL,
    viewport: { width: 360, height: 800 },
    reducedMotion: 'reduce',
  })
  const mobile = await phone.newPage()
  try {
    const { id } = await (
      await api.post(root + '/patients', { data: { firstName: 'Aïda', lastName: 'Exemple' } })
    ).json()
    const days = start(),
      day = days.toISODate()!
    const family: CreatedLink = await (
      await api.post(root + '/families', { data: { days: 30, patients: [{ id, alias: 'Essai' }] } })
    ).json()
    const request = await api.post(root + '/tasks', {
      data: {
        patientId: id,
        title: 'Après l’école',
        category: 'Liste d’attente',
        dueOn: today(),
        availability: {
          kind: 'Aligneurs',
          length: 25,
          earliest: 970,
          latest: 1040,
          days: [1, 3],
          from: day,
          until: days.plus({ days: 10 }).toISODate()!,
        },
      },
    })
    expect(request.status()).toBe(201)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/app/taches?vue=waiting')
    await page.getByRole('link', { name: 'Voir la semaine' }).click()
    await expect(field(page, 'Motif')).toHaveValue('Aligneurs')
    await expect(field(page, 'Durée')).toBeDisabled()
    await expect(page.locator('.vacancy-person')).toContainText('Aïda Exemple')
    expect(page.url()).not.toContain(id)
    await expect(cell(page, 1, 16)).toHaveCount(0)
    await expect(cell(page, 0, 16)).toHaveText('16:10')
    await expect(page.locator('.vacancy-hours button')).toHaveCount(10)
    await noOverflow(page)
    await cell(page, 0, 16).click()
    await expect(page.locator('.vacancy-side')).toBeFocused()
    await button(page, 'Retenir').click()
    await button(page, 'Semaine').click()
    await expect(cell(page, 0, 16)).toBeFocused()
    await cell(page, 2, 16).click()
    await time(page, '16:35').click()
    await button(page, 'Retenir').click()
    await button(page, 'Sept jours suivants').click()
    await cell(page, 0, 16).click()
    await button(page, 'Retenir').click()
    await time(page, '16:55').click()
    await expect(button(page, 'Retenir')).toBeDisabled()
    await expect(page.locator('.vacancy-item')).toHaveCount(3)
    await page.screenshot({ path: test.info().outputPath('choix.png'), fullPage: true })
    await button(page, 'Proposer ces horaires').click()
    await expect(page.locator('.chosen-offers button')).toHaveCount(3)
    await button(page, 'Publier la proposition').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.locator('.vacancy-basket')).toHaveCount(0)
    const proposals: VisitOffer[] = await (await api.get(root + '/offers')).json()
    expect(proposals[0].choices.map((c) => c.minute)).toEqual([970, 995, 970])
    expect(
      proposals[0].choices.every((s) => s.length === 25 && s.kind === 'Aligneurs' && s.practitionerId),
    ).toBeTruthy()
    expect(await (await api.get(root + '/visits')).json()).toEqual([])
    await mobile.goto('/famille#' + family.key)
    await expect(mobile.locator('.option-time')).toHaveCount(3)
    await mobile.locator('.option-time').nth(1).click()
    await button(mobile, 'Confirmer la réservation').click()
    await expect(mobile.locator('.family-appointment')).toContainText('Confirmé')
    const visits: Visit[] = await (await api.get(root + '/visits')).json()
    expect(visits).toHaveLength(1)
    expect(visits[0]).toMatchObject({
      day: days.plus({ days: 2 }).toISODate(),
      minute: 995,
      length: 25,
      kind: 'Aligneurs',
      status: 'confirmed',
      patientId: id,
    })
    const tasks: Task[] = await (await api.get(root + '/tasks')).json()
    expect(tasks[0].doneAt).toBeTruthy()
    await expect(page.getByText('La demande a changé')).toBeVisible({ timeout: 10000 })
    await noOverflow(page)
  } finally {
    await phone.close()
    await removeTestAccount(account)
  }
})
test('La recherche de places tient compte du dossier, des fermetures et des demandes en attente', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!)
  const { root, api } = account
  try {
    const first = start(),
      day = first.toISODate()!,
      next = first.plus({ days: 7 }).toISODate()!
    const { id } = await (
      await api.post(root + '/patients', { data: { firstName: 'Alix', lastName: 'Exemple' } })
    ).json()
    expect(
      (
        await api.post(root + '/tasks', {
          data: {
            patientId: id,
            title: 'Après 16 h',
            category: 'Liste d’attente',
            dueOn: today(),
            availability: {
              kind: 'Contrôle',
              length: 20,
              earliest: 960,
              latest: 1070,
              days: [1, 2, 3],
              from: day,
            },
          },
        })
      ).status(),
    ).toBe(201)
    expect(
      (
        await api.post(root + '/visits', {
          data: {
            slot: { patientId: id, day: next, minute: 960, length: 40, chair: 2, kind: 'Consultation' },
          },
        })
      ).status(),
    ).toBe(201)
    for (let i = 0; i < 5; i++) {
      const data = {
        slot: {
          patientId: null,
          day: first.plus({ days: i }).toISODate()!,
          minute: 960,
          length: 120,
          chair: 1,
          kind: 'Indisponibilité',
        },
      }
      expect((await api.post(root + '/visits', { data })).status()).toBe(201)
    }
    await page.setViewportSize({ width: 320, height: 680 })
    await page.goto('/app/agenda')
    await expect(button(page, 'Nouveau rendez-vous')).toBeVisible()
    await page.keyboard.press('Control+k')
    const quick = page.getByRole('textbox', { name: 'Recherche rapide' })
    await quick.fill('Disponibilités')
    await expect(page.locator('#choice-0')).toContainText('7 jours')
    await quick.fill('Créneaux contrôle Alix le ' + day + ' après l’école fauteuil 1')
    await page
      .getByRole('button', { name: /Comparer les disponibilités sur 7 jours · Alix Exemple/ })
      .click()
    await expect(field(page, 'Fauteuil')).toHaveValue('1')
    await expect(page.locator('.vacancy-person')).toContainText('Alix Exemple')
    await expect(button(page, 'Après 16 h')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('Aucun départ possible')).toBeVisible()
    await noOverflow(page)
    await page.getByRole('button', { name: /Voir le \d/ }).click()
    await expect(cell(page, 0, 16)).toHaveText('16:40')
    await button(page, 'Retirer le patient').click()
    await expect(cell(page, 0, 16)).toHaveText('16:00')
    await expect(page.locator('.vacancy-waiting')).toHaveCount(0)
    await time(page, '16:40').click()
    await expect(page.locator('.vacancy-waiting')).toContainText('Alix Exemple')
    await noOverflow(page)
    await button(page, 'Réserver').click()
    await expect(page.locator('#visit-form')).toContainText(
      'Cette réservation terminera la tâche associée.',
    )
    await button(page, 'Planifier').click()
    await expect(page.locator('.vacancy-saved')).toContainText('16:40')
    await expect(page.locator('.vacancy-candidate')).toHaveCount(0)
    const tasks: Task[] = await (await api.get(root + '/tasks')).json()
    expect(tasks[0].doneAt).toBeTruthy()
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
