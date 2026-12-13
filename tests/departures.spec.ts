import { readFile } from 'node:fs/promises'
import { AxeBuilder } from '@axe-core/playwright'
import { test, expect, type Page } from '@playwright/test'
import { connect, removeTestAccount, button, noOverflow } from './fixture'
import { at, today, atMinute } from '../shared/dates'
import { departureReview, futureVisits, type Departure } from '../shared/departures'
import type { Visit, Task } from '../shared/planning'
import { summarize } from '../shared/finance'

test('Un seul départ peut être finalisé sur deux postes et un rappel existant survit à la réouverture', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    const { api, root } = account
    const load = async (): Promise<Departure[]> =>
      (await api.get(root + '/departures?date=' + today())).json()
    const visits: Visit[] = await (await api.get(root + '/visits')).json()
    const [item] = await load()
    expect(item.action).toBeNull()
    const route = root + '/visits/' + item.visitId + '/departure'
    const send = (data: unknown) => api.post(route, { data })
    const base = { visitVersion: item.visitVersion, previous: null }
    const other = visits.find((v) => v.status === 'seated')!
    expect(
      (
        await api.post(root + '/visits/' + other.id + '/departure', {
          data: { ...base, action: 'take' },
        })
      ).status(),
    ).toBe(404)
    const claims = await Promise.all([
      send({ ...base, action: 'take' }),
      send({ ...base, action: 'take' }),
    ])
    expect(claims.map((r) => r.status()).sort()).toEqual([201, 409])
    const [mine] = await load()
    expect(mine.action).toBe('take')
    const release = await send({ ...base, action: 'release', previous: mine.previous })
    expect(release.status()).toBe(201)
    const previous = (await release.json()).id
    const pending = futureVisits(visits, item.patientId)
    for (const n of pending)
      expect(
        (
          await api.patch(root + '/visits/' + n.id + '/status', {
            data: { version: n.version, status: 'cancelled' },
          })
        ).ok(),
      ).toBe(true)
    const ledger = summarize(await (await api.get(root + '/finance?patient=' + item.patientId)).json())
    const review = departureReview(item.patientVersion, undefined, ledger.due)
    const finish = { ...base, action: 'finish', previous, review, reminderOn: today() }
    for (const wrong of [
      { ...review, due: ledger.due + 1 },
      { ...review, patientVersion: review.patientVersion + 1 },
      { ...review, next: { id: other.id, version: other.version } },
    ])
      expect((await send({ ...finish, review: wrong })).status()).toBe(409)
    const results = await Promise.all([send(finish), send(finish)])
    expect(results.map((r) => r.status()).sort()).toEqual([201, 409])
    const [closed] = await load()
    expect(closed.action).toBe('finish')
    expect(closed.openTaskId).toBeTruthy()
    expect(closed.due).toBe(review.due)
    expect(closed.nextDay).toBeNull()
    const reopened = await send({ ...base, previous: closed.previous, action: 'reopen' })
    expect(reopened.status()).toBe(201)
    const again = (await reopened.json()).id
    expect((await send({ ...finish, previous: again })).status()).toBe(409)
    expect((await send({ ...finish, previous: again, reminderOn: null })).status()).toBe(201)
    const [final] = await load()
    expect(final.openTaskId).toBe(closed.openTaskId)
    const tasks: Task[] = await (await api.get(root + '/tasks')).json()
    const recorded = tasks.filter(
      (t) => t.patientId === item.patientId && t.title.startsWith('Organiser le prochain rendez-vous'),
    )
    expect(recorded).toHaveLength(1)
    expect(recorded[0].id).toBe(final.openTaskId)
    const log: { source: string; id: string; title: string }[] = await (
      await api.get(root + '/patients/' + item.patientId + '/history')
    ).json()
    const departures = log.filter((e) => e.source === 'departure')
    expect(departures).toHaveLength(3)
    expect(departures.every((e) => e.id === item.visitId)).toBe(true)
    expect(departures.filter((e) => e.title === 'Départ rouvert')).toHaveLength(1)
    expect((await api.delete(root + '/examples', { data: {} })).ok()).toBe(true)
    expect(await load()).toEqual([])
  } finally {
    await removeTestAccount(account)
  }
})

async function inspect(page: Page) {
  await noOverflow(page)
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect
    .soft(audit.violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]))
    .toEqual([])
}
type Practice = Awaited<ReturnType<typeof connect>>
async function clearVisits({ api, root }: Practice) {
  const [item]: Departure[] = await (await api.get(root + '/departures?date=' + today())).json()
  const visits: Visit[] = await (await api.get(root + '/visits')).json()
  for (const n of futureVisits(visits, item.patientId))
    expect(
      (
        await api.patch(root + '/visits/' + n.id + '/status', {
          data: { version: n.version, status: 'cancelled' },
        })
      ).ok(),
    ).toBe(true)
  return item
}
async function schedule({ api, root }: Practice, patientId: string) {
  const slot = {
    kind: 'Contrôle',
    minute: 870,
    length: 25,
    chair: 1,
    day: at(today()).plus({ weeks: 9 }).startOf('week').toISODate()!,
    patientId,
    remark: 'Strictement interne',
  }
  const result = await api.post(root + '/visits', { data: { slot, count: 3, interval: 1 } })
  expect(result.status()).toBe(201)
  return (await result.json()) as Visit[]
}

test('Accueil · prise en charge, trois cartes sans identité, planning modifié puis départ et réouverture', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    const item = await clearVisits(account)
    const slots = await schedule(account, item.patientId)
    await page.setViewportSize({ width: 1440, height: 960 })
    await page.goto('/app/accueil')
    await page.getByRole('link', { name: 'Départs 1 à traiter', exact: true }).click()
    await button(page, 'Je m’en occupe').click()
    await expect(button(page, 'Rendre à l’équipe')).toBeVisible()
    await inspect(page)
    await button(page, 'Carte de rendez-vous').click()
    const qr = page.locator('.pass-code img')
    await expect(qr).toBeVisible()
    await inspect(page)
    await qr.screenshot({ path: test.info().outputPath('carte.png') })
    await button(page, 'Carte suivante').click()
    await expect(page.getByText('Rendez-vous 2 sur 3')).toBeVisible()
    const calendar = page.waitForEvent('download')
    await button(page, 'Agenda .ics').click()
    const saved = test.info().outputPath('carte.ics')
    await (await calendar).saveAs(saved)
    const text = await readFile(saved, 'utf8')
    expect(text).toContain('SUMMARY:Rendez-vous au cabinet')
    expect(text).toContain(
      'DTSTART:' + atMinute(slots[1].day, 870).toUTC().toFormat("yyyyLLdd'T'HHmmss'Z'"),
    )
    expect(text).toMatch(/UID:[a-f0-9]{32}@super-orto/)
    for (const secret of [
      item.patientId,
      slots[1].id,
      'Contrôle',
      'Jade',
      'Martin',
      'Strictement interne',
    ])
      expect(text).not.toContain(secret)
    await page.getByLabel('Inclure les 3 cartes dans le PDF').check()
    const download = page.waitForEvent('download', { timeout: 15000 })
    await button(page, 'Cartes PDF (3)').click()
    await (await download).saveAs(test.info().outputPath('cartes.pdf'))
    const cancel = async (slot: Visit) =>
      expect(
        (
          await account.api.patch(account.root + '/visits/' + slot.id + '/status', {
            data: { version: slot.version, status: 'cancelled' },
          })
        ).status(),
      ).toBe(200)
    await cancel(slots[1])
    await expect(page.getByText(/Le planning a changé/)).toBeVisible({ timeout: 10000 })
    await expect(qr).toHaveCount(0)
    await expect(button(page, 'Cartes PDF (3)')).toBeDisabled()
    await page.keyboard.press('Escape')
    await button(page, 'Finaliser le départ').click()
    await cancel(slots[0])
    await expect(page.getByText(/La situation a changé/)).toBeVisible({ timeout: 10000 })
    await expect(button(page, 'Confirmer le départ')).toBeDisabled()
    await button(page, 'Annuler').click()
    await button(page, 'Finaliser le départ').click()
    await button(page, 'Confirmer le départ').click()
    await expect(page.locator('.exit-history')).toContainText('Départ terminé')
    await inspect(page)
    await button(page, 'Rouvrir le départ').click()
    await button(page, 'Rouvrir').click()
    await expect(button(page, 'Je m’en occupe')).toBeVisible()
    await button(page, 'Détails').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Carte de rendez-vous' }).click()
    await expect(qr).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await page.goto('/app/patients/' + item.patientId + '?onglet=historique')
    await page
      .getByRole('button', { name: /Départ rouvert/ })
      .first()
      .click()
    await page.getByRole('link', { name: 'Passer à l’accueil' }).click()
    await expect(button(page, 'Je m’en occupe')).toBeVisible()
  } finally {
    await removeTestAccount(account)
  }
})

test('Départ mobile · mode discret, règlement, rappel unique et rendez-vous fixé au même dossier', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    const { root, api } = account
    const { patientId } = await clearVisits(account)
    const date = today()
    const response = await api.post(root + '/quotes', {
      data: {
        patientId,
        date,
        title: 'Devis fictif',
        items: [{ label: 'Suivi', qty: 1, price: 3800 }],
        schedule: [{ date, amount: 3800 }],
      },
    })
    expect(response.status()).toBe(201)
    const { id } = await response.json()
    expect(
      (await api.patch(root + '/quotes/' + id, { data: { status: 'accepted', version: 1 } })).status(),
    ).toBe(200)
    await page.addInitScript(() => localStorage.setItem('orto.room.mask', 'yes'))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/app/departs')
    await expect(page.getByText('Mode discret')).toBeVisible()
    const main = page.locator('main')
    await expect(main).not.toContainText('Jade')
    await expect(main).not.toContainText('38,00')
    await button(page, 'Afficher les détails').click()
    await expect(page.locator('.exit-ticket')).toContainText('38,00')
    await inspect(page)
    await button(page, 'Enregistrer un règlement').first().click()
    await button(page, 'Valider le règlement').click()
    await expect(page.getByText('Rien à régler aujourd’hui')).toBeVisible()
    await button(page, 'Finaliser le départ').click()
    await page.getByLabel('Créer un rappel pour l’équipe').check()
    await expect(page.getByLabel('Date du rappel')).toHaveValue(at(date).plus({ days: 1 }).toISODate()!)
    await inspect(page)
    await button(page, 'Confirmer le départ').click()
    await expect(page.locator('.exit-history')).toContainText('Rappel créé')
    await button(page, 'Rouvrir le départ').click()
    await button(page, 'Rouvrir').click()
    await button(page, 'Planifier un rendez-vous').click()
    await expect(page.getByRole('dialog')).toContainText('Jade Martin')
    await button(page, 'Planifier').click()
    await button(page, 'Carte de rendez-vous').click()
    await expect(page.locator('.pass-code img')).toBeVisible()
    await inspect(page)
    await page.keyboard.press('Escape')
    await button(page, 'Finaliser le départ').click()
    await expect(page.getByRole('dialog')).toContainText('Un rappel est déjà ouvert')
    await expect(page.getByLabel('Créer un rappel pour l’équipe')).toHaveCount(0)
    await button(page, 'Confirmer le départ').click()
    await expect(page.locator('.exit-history')).toBeVisible()
    const [finished]: Departure[] = await (await api.get(root + '/departures?date=' + date)).json()
    expect(finished.due).toBe(0)
    expect(finished.openTaskId).toBeTruthy()
    expect(finished.nextDay).toBeTruthy()
    await button(page, 'Masquer les détails').click()
    await expect(main).not.toContainText('Jade')
    await button(page, 'Jour précédent').click()
    await expect(page.getByLabel('Jour des départs')).toHaveValue(
      at(date).minus({ days: 1 }).toISODate()!,
    )
    await button(page, 'Aujourd’hui').click()
    await button(page, 'Terminés 1').click()
    await expect(page.getByText('Mode discret')).toBeVisible()
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
