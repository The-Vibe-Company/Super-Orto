import { test, expect, type Page } from '@playwright/test'
import { button, connect, noOverflow, register, removeTestAccount } from './fixture'
import { now } from '../shared/dates'
import { type PatientSummary, type Clinic } from '../shared/models'
import { standardAvailability } from '../shared/offers'
import type { Task, Visit, Slot } from '../shared/planning'
import type { Reason } from '../shared/reasons'

const path = '/app/parametres?onglet=motifs'
const custom: Reason = { name: 'Suivi numérique', length: 35, color: 'iris', hidden: false }
async function quick(page: Page, text: string) {
  await page.keyboard.press('Control+k')
  const box = page.getByRole('textbox', { name: 'Recherche rapide' })
  await box.fill(text)
  await expect(page.locator('#choice-0')).toContainText('Louise Moreau')
  await box.press('Enter')
}
test('Le cabinet choisit son motif, le retrouve par commande puis modifie ses durées sans décaler de séance', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.setViewportSize({ width: 1440, height: 940 })
    await page.goto('/app/agenda?vue=jour')
    await button(page, 'Affichage de l’agenda').click()
    await page.getByRole('link', { name: 'Personnaliser les motifs du cabinet' }).click()
    await expect(page).toHaveURL(new RegExp('onglet=motifs'))
    await button(page, 'Nouveau motif').click()
    await page.getByRole('textbox', { name: /Nom du motif/ }).fill(custom.name)
    await button(page, 'Ajouter cinq minutes').click()
    await page.getByRole('radio', { name: 'Iris' }).check()
    await expect(page.locator('.reason-edit-view')).toContainText('09:35')
    await button(page, 'Ajouter le motif').click()
    const row = page.getByRole('button', { name: /Modifier Suivi numérique/ })
    await expect(row).toContainText('35 min')
    await noOverflow(page)
    const date = now().startOf('week').plus({ weeks: 5 }).toISODate()!
    await quick(page, 'RDV suivi numerique Louise Moreau ' + date + ' à 10 h')
    const form = page.locator('#visit-form')
    await expect(form.locator('select').first()).toHaveValue(custom.name)
    await expect(form.getByLabel('Durée (min)')).toHaveValue('35')
    await button(page, 'Planifier').click()
    await expect(form).toHaveCount(0)
    await row.click()
    await page.getByLabel('Durée proposée (min)').fill('65')
    await page.getByRole('radio', { name: 'Pistache' }).check()
    await button(page, 'Enregistrer').click()
    await expect(row).toContainText('65 min')
    await page.goto('/app/agenda?vue=jour&date=' + date)
    const visit = page.locator('.cal-event').filter({ hasText: 'Louise Moreau' })
    await expect(visit).toHaveClass(/pistachio/)
    await visit.click()
    await expect(page.getByRole('dialog')).toContainText('10:35 · 35 min')
    await page.keyboard.press('Escape')
    await page.goto('/app/disponibilites?date=' + date)
    const filters = page.locator('.vacancy-filters')
    await filters.getByLabel('Motif').selectOption(custom.name)
    await expect(filters.getByLabel('Durée')).toHaveValue('65')
    await quick(page, 'Liste d’attente Suivi numérique Louise')
    await expect(page.locator('.availability').getByLabel('Durée (min)')).toHaveValue('65')
    await expect(page.locator('.availability').getByLabel('Motif du rendez-vous')).toHaveValue(
      custom.name,
    )
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
test('Mobile · modifier un motif de base, rétablir les valeurs, retrouver un motif archivé et le réactiver', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!)
  try {
    await page.setViewportSize({ width: 360, height: 770 })
    await page.goto(path)
    const control = page.getByRole('button', { name: /Modifier Contrôle/ })
    await control.click()
    await button(page, 'Ajouter cinq minutes').click()
    await page.getByRole('radio', { name: 'Rose' }).check()
    await noOverflow(page)
    await button(page, 'Enregistrer').click()
    await expect(control).toContainText('25 min')
    await page.reload()
    await control.click()
    await button(page, 'Réglages d’origine').click()
    await expect(page.getByLabel('Durée proposée (min)')).toHaveValue('20')
    await button(page, 'Enregistrer').click()
    await expect(control).toContainText('20 min')
    await button(page, 'Nouveau motif').click()
    const label = page.getByRole('textbox', { name: /Nom du motif/ })
    await label.fill('controle')
    await button(page, 'Ajouter le motif').click()
    await expect(page.getByRole('dialog')).toContainText('Ce nom existe déjà')
    await label.fill(custom.name)
    await button(page, 'Ajouter le motif').click()
    const row = page.getByRole('button', { name: /Modifier Suivi numérique/ })
    await row.click()
    await button(page, 'Archiver ce motif').click()
    await button(page, 'Archiver').click()
    await expect(row).toHaveCount(0)
    await button(page, 'Archivés · 1').click()
    await page.getByRole('button', { name: /Réactiver Suivi numérique/ }).click()
    await button(page, 'Réactiver').click()
    await expect(row).toBeVisible()
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
test('Motifs · une seule modification simultanée, correction de séance et demande existante après archivage', async ({
  baseURL,
}) => {
  const account = await register(baseURL!)
  try {
    const { api, root } = account
    const info = async (): Promise<Clinic> => (await api.get(root)).json()
    const save = (version: number, motif: Reason, create: boolean) =>
      api.put(root + '/motifs', { data: { version, create, motif } })
    const version = (await info()).version
    const replies = await Promise.all([save(version, custom, true), save(version, custom, true)])
    expect(replies.map((r) => r.status()).sort()).toEqual([200, 409])
    const practice = await info()
    for (const motif of [
      { ...custom, name: 'SUIVI NUMERIQUE' },
      { ...custom, name: 'indisponibilité' },
      { ...custom, name: 'Dépose' },
      { ...custom, length: 16 },
    ])
      expect((await save(practice.version, motif, true)).status()).toBe(422)
    expect(
      (
        await api.patch(root, {
          data: {
            name: practice.name,
            version: practice.version,
            settings: { ...practice.settings, motifs: [], phone: '00 00 00 00 00' },
          },
        })
      ).status(),
    ).toBe(200)
    expect((await info()).settings.motifs).toEqual([custom])
    const person: PatientSummary = await (
      await api.post(root + '/patients', { data: { firstName: 'Mila', lastName: 'Exemple' } })
    ).json()
    const day = now().startOf('week').plus({ weeks: 4 }).toISODate()!
    const slot: Slot = {
      patientId: person.id,
      day,
      minute: 610,
      length: 35,
      kind: custom.name,
      chair: 1,
      practitionerId: null,
      remark: '',
    }
    const book = (value: Slot, task?: Task) =>
      api.post(root + '/visits', {
        data: { slot: value, task: task && { id: task.id, version: task.version } },
      })
    expect((await book({ ...slot, kind: 'Inconnu' })).status()).toBe(422)
    const result = await book(slot)
    expect(result.status()).toBe(201)
    const visit: Visit = (await (await api.get(root + '/visits')).json())[0]
    const wait = {
      patientId: person.id,
      category: 'Liste d’attente',
      dueOn: day,
      title: 'Proposer une séance',
      availability: { ...standardAvailability, kind: custom.name, length: 35 },
    }
    const queue = () => api.post(root + '/tasks', { data: wait })
    const task: Task = await (await queue()).json()
    expect(task.id).toBeTruthy()
    expect((await save((await info()).version, { ...custom, hidden: true }, false)).status()).toBe(200)
    const second = { ...slot, minute: 690 }
    expect((await book(second)).status()).toBe(422)
    expect((await queue()).status()).toBe(422)
    expect(
      (
        await api.put(root + '/visits/' + visit.id, {
          data: { slot: { ...slot, minute: 575 }, version: visit.version },
        })
      ).status(),
    ).toBe(200)
    expect((await book(second, task)).status()).toBe(201)
    expect((await (await api.get(root + '/tasks')).json())[0].doneAt).toBeTruthy()
    expect(await (await api.get(root + '/visits')).json()).toHaveLength(2)
  } finally {
    await removeTestAccount(account)
  }
})
