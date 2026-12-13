import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { now } from '../shared/dates'
import type { Slot, Visit } from '../shared/planning'
import type { Clinic } from '../shared/models'

const monday = now().startOf('week').plus({ weeks: 3 })
const day = monday.toISODate()!
const route = '/app/passages?date=' + day
const clock = (page: Page) => page.locator('.round-clock time')
const active = (page: Page) => page.locator('.turn-time[aria-current=time]')
const team = (page: Page) => page.getByRole('combobox', { name: 'Praticien' })
const names = /Alba|Coralie|Leïla|Fictif|Contrôle|Fraise/
async function practice(account: Awaited<ReturnType<typeof connect>>, chairs = 2) {
  const { root, api } = account
  const { name, version, settings, members }: Clinic = await (await api.get(root)).json()
  if (chairs !== settings.chairs)
    expect(
      (await api.patch(root, { data: { name, version, settings: { ...settings, chairs } } })).status(),
    ).toBe(200)
  const patients: string[] = await Promise.all(
    ['Alba', 'Coralie', 'Leïla'].map(
      async (firstName) =>
        (await (await api.post(root + '/patients', { data: { firstName, lastName: 'Fictif' } })).json())
          .id,
    ),
  )
  const doctor = members[0].id
  const book = async (n: number, extra: Partial<Slot>) => {
    const slot = {
      kind: 'Contrôle',
      minute: 540,
      day,
      chair: 1,
      practitionerId: doctor,
      patientId: patients[n],
      length: 40,
      remark: 'Fraise',
      ...extra,
    }
    const res = await api.post(root + '/visits', { data: { slot } })
    expect(res.status()).toBe(201)
    const [visit]: Visit[] = await res.json()
    return visit
  }
  const ends = () =>
    book(0, {
      passages: [
        { start: 0, end: 10 },
        { start: 30, end: 40 },
      ],
    })
  const middle = () => book(1, { chair: chairs, length: 30, passages: [{ start: 10, end: 30 }] })
  return { book, ends, middle, doctor }
}
test('De l’agenda aux deux fauteuils, affectation, discrétion, PDF et CSV', async ({
  page,
  baseURL,
}, info) => {
  const account = await connect(page, baseURL!)
  try {
    const { book, ends, middle, doctor } = await practice(account)
    await ends()
    await middle()
    await book(2, { practitionerId: null, minute: 640, length: 20 })
    await page.goto('/app/agenda?vue=jour&date=' + day)
    await page.getByRole('link', { name: 'Passages', exact: true }).click()
    await expect(clock(page)).toHaveText('09:00')
    await expect(team(page)).toHaveValue(doctor)
    await expect(page.locator('.station-line canvas[data-pose=still]')).toBeVisible()
    await expect(page.locator('.turn-time')).toHaveCount(3)
    expect(await page.locator('.turn-page').innerHTML()).not.toMatch(names)
    await expect(page.locator('.turn-open')).toHaveCount(0)
    await expect(active(page)).toContainText('Passage 1 sur 2')
    await button(page, 'Passage suivant').click()
    await expect(page.locator('.station[data-current=yes]')).toHaveAttribute('data-station', '2')
    await expect(clock(page)).toHaveText('09:10')
    await button(page, 'Passage précédent').click()
    await button(page, 'Parcourir les passages au fauteuil 1').press('Enter')
    await expect(clock(page)).toHaveText('09:30')
    await expect(active(page)).toContainText('Passage 2 sur 2')
    await page.locator('.station[data-station="2"]').click()
    await expect(clock(page)).toHaveText('09:10')
    await button(page, 'Zoom 3 h').click()
    await expect(button(page, 'Zoom 3 h')).toHaveAttribute('aria-pressed', 'true')
    await button(page, 'Afficher les noms').click()
    await expect(page.locator('.turn-time').first()).toContainText('Alba Fictif')
    await page.locator('.turn-open').first().click()
    await expect(page.getByRole('dialog').locator('.passage-info')).toContainText('09:30')
    await page.keyboard.press('Escape')
    await button(page, '1 à attribuer').click()
    await expect(page.locator('.turn-time')).toContainText('Leïla Fictif')
    await page.locator('.turn-open').click()
    await button(page, 'Modifier').click()
    await page.locator('#visit-form').getByRole('combobox', { name: 'Praticien' }).selectOption(doctor)
    await button(page, 'Enregistrer').click()
    await expect(page.locator('.turn-time')).toHaveCount(4)
    await expect(clock(page)).toHaveText('10:40')
    await expect(button(page, '1 à attribuer')).toHaveCount(0)
    await button(page, 'Afficher les noms').click()
    for (const format of ['pdf', 'csv']) {
      await button(page, 'Exporter').click()
      const [dl] = await Promise.all([
        page.waitForEvent('download'),
        button(page, format === 'pdf' ? 'Imprimer en PDF' : 'Télécharger le CSV').click(),
      ])
      expect(dl.suggestedFilename()).toContain(day)
      await dl.saveAs(info.outputPath('passages.' + format))
      if (format === 'csv') {
        const contents = await readFile(await dl.path(), 'utf8')
        expect(contents).not.toMatch(names)
        expect(contents).toMatch(/09:00.*P-\d+.*1 \/ 2[\s\S]*09:10[\s\S]*09:30.*2 \/ 2[\s\S]*10:40/)
      }
    }
    await button(page, 'Jour suivant').click()
    await expect(button(page, 'Afficher les noms')).toBeVisible()
    await expect(button(page, 'Exporter')).toBeDisabled()
    await button(page, 'Rendez-vous').click()
    const form = page.locator('#visit-form')
    await expect(form.locator('input[type=date]')).toHaveValue(monday.plus({ days: 1 }).toISODate()!)
    await expect(form.getByRole('combobox', { name: 'Praticien' })).toHaveValue(doctor)
    await page.keyboard.press('Escape')
    await button(page, 'Jour précédent').click()
    await expect(page.locator('.turn-time')).toHaveCount(4)
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
test('Les six fauteuils suivent les ajouts et annulations du cabinet sans recharger', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!)
  try {
    const { ends, middle } = await practice(account, 6)
    await page.setViewportSize({ width: 1210, height: 840 })
    await page.goto(route)
    await expect(page.locator('.station')).toHaveCount(6)
    await expect(button(page, 'Exporter')).toBeDisabled()
    const first = await ends()
    await expect(page.locator('.turn-time')).toHaveCount(2, { timeout: 10000 })
    await middle()
    await expect(page.locator('.turn-time')).toHaveCount(3, { timeout: 10000 })
    await button(page, 'Passage suivant').click()
    await expect(active(page)).toContainText('F6')
    await expect(page.locator('.station[data-current=yes]')).toHaveAttribute('data-station', '6')
    await button(page, 'Afficher les noms').click()
    await expect(active(page)).toContainText('Coralie')
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(page.locator('.turn-page')).not.toContainText('Coralie')
    const cancelled = await account.api.patch(account.root + '/visits/' + first.id + '/status', {
      data: { version: first.version, status: 'cancelled' },
    })
    expect(cancelled.ok()).toBe(true)
    await expect(page.locator('.turn-time')).toHaveCount(1, { timeout: 10000 })
    await expect(page.locator('.station[data-station="1"]')).toBeDisabled()
    await expect(active(page)).toContainText('F6')
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
test('Lecture de l’exemple en 3D, clavier, tactile et interruption graphique sans changer l’agenda', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!)
  try {
    await page.goto('/app/agenda')
    await expect(page.getByRole('link', { name: 'Passages', exact: true })).toBeVisible()
    await page.keyboard.press('Control+k')
    const input = page.getByRole('textbox', { name: 'Recherche rapide' })
    await input.fill('passages du praticien')
    await expect(page.locator('#choice-0')).toContainText('Passages du praticien')
    await input.press('Enter')
    await button(page, 'Essayer sur deux fauteuils').click()
    await expect(active(page)).toContainText('Jade')
    await expect(page.locator('.turn-time')).toHaveCount(11)
    await expect(page.locator('.round-totals')).toContainText('2 h 55')
    await expect(page.locator('.round-totals')).toContainText('4 h 25')
    const canvas = page.locator('.station-line canvas[data-pose=still]')
    await expect(canvas).toBeVisible()
    await button(page, 'Lire les passages').click()
    await expect(clock(page)).toHaveText('09:10', { timeout: 6000 })
    await button(page, 'Suspendre la lecture').click()
    await expect(active(page)).toContainText('Zoé')
    await page.getByRole('slider', { name: 'Heure du planning' }).press('ArrowRight')
    await expect(clock(page)).toHaveText('09:11')
    await button(page, 'Zoom 1 h').click()
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.locator('.app-mobile').last()).toBeVisible()
    await page.locator('.turn-time').nth(2).click()
    await expect(clock(page)).toHaveText('09:30')
    await expect(page.locator('.round-board')).toBeInViewport()
    await canvas.evaluate((el) => el.dispatchEvent(new Event('webglcontextlost')))
    await expect(page.locator('.station-line')).toHaveAttribute('data-render', 'still')
    await button(page, 'Passage précédent').click()
    await expect(clock(page)).toHaveText('09:10')
    await expect(active(page)).toContainText('Zoé')
    await noOverflow(page)
    await button(page, 'Quitter l’exemple').click()
    await expect(button(page, 'Afficher les noms')).toBeVisible()
    expect(await (await account.api.get(account.root + '/visits')).json()).toEqual([])
  } finally {
    await removeTestAccount(account)
  }
})
