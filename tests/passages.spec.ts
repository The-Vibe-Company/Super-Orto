import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { button, connect, noOverflow, register, removeTestAccount } from './fixture'
import { now } from '../shared/dates'
import { timeText, type Slot, type Visit } from '../shared/planning'
import type { Clinic } from '../shared/models'
import type { PublicDesk } from '../shared/booking'
import type { CreatedLink } from '../shared/family'

const monday = now().startOf('week').plus({ weeks: 3 })
const day = monday.toISODate()!
const ends = [
  { start: 0, end: 10 },
  { start: 30, end: 40 },
]
const middle = [{ start: 10, end: 30 }]
const example = 'Suivi numérique'
async function practice({ api, root }: Awaited<ReturnType<typeof register>>) {
  const clinic: Clinic = await (await api.get(root)).json()
  const [patientId, second, third]: string[] = await Promise.all(
    ['Alba', 'Coralie', 'Leïla'].map(
      async (firstName) =>
        (await (await api.post(root + '/patients', { data: { firstName, lastName: 'Fictif' } })).json())
          .id,
    ),
  )
  const practitionerId = clinic.members[0].id
  const visit: Slot = {
    patientId,
    practitionerId,
    day,
    kind: 'Contrôle',
    minute: 540,
    length: 40,
    chair: 1,
    passages: ends,
    remark: '',
  }
  return { clinic, visit, practitionerId, second, third }
}
test('Deux fauteuils en parallèle et un seul praticien, y compris en écriture simultanée, réactivation et série', async ({
  baseURL,
}) => {
  const account = await register(baseURL!)
  const { api, root } = account
  try {
    const { clinic, visit, second, third } = await practice(account)
    const { name, version, settings } = clinic
    expect(
      (
        await api.patch(root, { data: { name, version, settings: { ...settings, chairs: 3 } } })
      ).status(),
    ).toBe(200)
    const path = root + '/visits'
    const book = (slot: Slot, count = 1) => api.post(path, { data: { slot, count, interval: 1 } })
    const list = async (): Promise<Visit[]> => (await api.get(path)).json()
    const [first]: Visit[] = await (await book(visit)).json()
    expect(first).toMatchObject(visit)
    const b = { ...visit, patientId: second, chair: 2, passages: middle }
    const c = { ...b, patientId: third, chair: 3 }
    for (const u of [
      { practitionerId: null },
      { passages: [{ start: 5, end: 45 }] },
      { passages: [] },
    ]) {
      expect((await book({ ...b, ...u })).status()).toBe(422)
    }
    for (const u of [
      { patientId: first.patientId },
      { chair: 1 },
      { passages: null },
      { minute: 539 },
      { minute: 541 },
    ]) {
      expect((await book({ ...b, ...u })).status()).toBe(409)
    }
    const both = await Promise.all([book(b), book(c)])
    expect(both.map((r) => r.status()).sort()).toEqual([201, 409])
    const [occupied]: Visit[] = await both.find((r) => r.status() === 201)!.json()
    expect(occupied.passages).toEqual(middle)
    const rejected = occupied.chair === 2 ? c : b
    expect(await list()).toHaveLength(2)
    expect(
      (
        await api.put(path + '/' + first.id, {
          data: { version: first.version, slot: { ...visit, passages: null } },
        })
      ).status(),
    ).toBe(409)
    const status = (state: string, v: number) =>
      api.patch(path + '/' + occupied.id + '/status', { data: { version: v, status: state } })
    expect((await status('cancelled', 1)).status()).toBe(200)
    expect((await book(rejected)).status()).toBe(201)
    expect((await status('scheduled', 2)).status()).toBe(409)
    const earlier = { ...rejected, day: monday.minus({ weeks: 1 }).toISODate()! }
    expect((await book(earlier, 2)).status()).toBe(409)
    const final = await list()
    expect(final).toHaveLength(3)
    expect(final.find((v) => v.id === first.id)).toMatchObject({ passages: ends, version: 1 })
    expect(final.find((v) => v.id === occupied.id)).toMatchObject({
      passages: middle,
      status: 'cancelled',
      version: 2,
    })
  } finally {
    await removeTestAccount(account)
  }
})
test('Le motif répartit les passages de deux enfants, les créneaux apparaissent dans le détail et le planning de l’équipe', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.setViewportSize({ width: 1440, height: 940 })
    await page.goto('/app/parametres?onglet=motifs')
    await button(page, 'Nouveau motif').click()
    await page.getByRole('textbox', { name: /Nom du motif/ }).fill(example)
    for (let i = 0; i < 2; i++) await button(page, 'Ajouter cinq minutes').click()
    await page.locator('.passage-title').click()
    await button(page, '5 min au début et à la fin').click()
    await button(page, '+5 à +10 min').click()
    await button(page, '+30 à +35 min').click()
    await expect(page.locator('.passage-title')).toContainText('20 min sur 40 min')
    await button(page, 'Ajouter le motif').click()
    await expect(page.getByRole('button', { name: /Modifier Suivi numérique/ })).toBeVisible()
    await page.goto('/app/familles?vue=homes')
    await button(page, 'Planifier ensemble').click()
    await page.getByLabel('Motif de Jade Martin').selectOption(example)
    await page.getByLabel('Motif de Zoé Martin').selectOption('Empreintes')
    await expect(button(page, 'En parallèle')).toBeDisabled()
    await page.locator('.sibling-row .passage-title').last().click()
    for (const pos of [0, 5])
      await page
        .locator('.sibling-row .passage-steps button')
        .nth(pos / 5)
        .click()
    await page.locator('.sibling-row .passage-title').last().click()
    await button(page, 'En parallèle').click()
    await page.locator('.siblings-times button').first().click()
    await expect(page.locator('.siblings-summary')).toContainText('Passages')
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.locator('.app-mobile').last()).toBeVisible()
    await expect(page.locator('.modal-body')).toBeInViewport()
    expect(
      await page.locator('.modal-body').evaluate((e) => e.scrollWidth - e.clientWidth),
    ).toBeLessThanOrEqual(1)
    await noOverflow(page)
    const created = page.waitForResponse(
      (r) =>
        r.url().includes('/households/') &&
        r.url().endsWith('/visits') &&
        r.request().method() === 'POST',
    )
    await button(page, 'Réserver les 2 rendez-vous').click()
    const response = await created
    expect(response.status()).toBe(201)
    const [one, two]: Visit[] = await response.json()
    expect(one.passages).toEqual(ends)
    expect(two.passages).toEqual(middle)
    expect(one.minute).toBe(two.minute)
    expect(one.practitionerId).toBe(two.practitionerId)
    expect(one.chair).not.toBe(two.chair)
    await page.setViewportSize({ width: 1440, height: 940 })
    await page.goto('/app/agenda?vue=jour&date=' + one.day)
    const events = page.locator('.cal-event').filter({ has: page.locator('.cal-passages') })
    await expect(events).toHaveCount(2)
    await button(page, 'Exporter').click()
    const dl = page.waitForEvent('download')
    await page.getByRole('button', { name: /Télécharger le CSV/ }).click()
    const csv = await readFile(await (await dl).path(), 'utf8')
    expect(csv).toContain('Passages praticien')
    expect(csv).toContain(
      timeText(one.minute) +
        '-' +
        timeText(one.minute + 10) +
        ' / ' +
        timeText(one.minute + 30) +
        '-' +
        timeText(one.minute + 40),
    )
    expect(csv).not.toMatch(/Martin|Zoé|Jade|Empreintes/)
    await events.filter({ has: page.locator('.cal-passages i:nth-child(2)') }).click()
    const text = page.locator('.passage-info')
    await expect(text).toContainText('20 min')
    await expect(text).toContainText(timeText(one.minute + 30))
    await page.setViewportSize({ width: 360, height: 800 })
    await page
      .getByRole('button', { name: /^Modifier/ })
      .first()
      .click()
    const form = page.locator('#visit-form')
    await form.locator('.passage-title').click()
    await expect(form.locator('.passage-steps [aria-pressed=true]')).toHaveCount(4)
    await form.getByLabel('Durée (min)').fill('30')
    await expect(form.locator('.passage-title')).toContainText('Toute la séance')
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
test('La grille trouve 9 h pour un passage à 9 h 10, la famille ne reçoit que la durée du rendez-vous', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!)
  const { api, root } = account
  try {
    const { visit, clinic, second } = await practice(account)
    const motif = { name: example, length: 30, color: 'iris', hidden: false, passages: middle }
    expect(
      (
        await api.put(root + '/motifs', { data: { version: clinic.version, motif, create: true } })
      ).status(),
    ).toBe(200)
    expect((await api.post(root + '/visits', { data: { slot: visit } })).status()).toBe(201)
    const link: CreatedLink = await (
      await api.post(root + '/families', {
        data: { days: 30, patients: [{ id: second, alias: 'Coco' }] },
      })
    ).json()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/app/disponibilites?date=' + day)
    await page.getByRole('combobox', { name: 'Motif', exact: true }).selectOption(example)
    await page.getByRole('combobox', { name: 'Fauteuil', exact: true }).selectOption('2')
    const cell = page.locator('[data-cell="0-9"]')
    await expect(cell).toHaveText('09:00')
    await page.locator('.passage-title').click()
    await button(page, 'Toute la séance').click()
    await expect(cell).toHaveText('09:40')
    await page.getByRole('button', { name: /Reprendre le motif/ }).click()
    await expect(cell).toHaveText('09:00')
    await cell.click()
    await expect(page.locator('.vacancy-actions .passage-info')).toContainText('09:10')
    await button(page, 'Choisir un patient pour proposer').click()
    await page.getByRole('button', { name: /Coralie Fictif/ }).click()
    await button(page, 'Retenir').click()
    await button(page, 'Proposer cet horaire').click()
    await expect(page.locator('.chosen-offers')).toContainText('09:10')
    await button(page, 'Publier la proposition').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const view = async () => (await api.post('/api/family/view', { data: { key: link.key } })).json()
    const data = await view()
    const [offer] = data.offers
    expect(offer.choices).toEqual([{ index: 0, day, minute: 540, length: 30 }])
    expect(JSON.stringify(data)).not.toMatch(/passages|practitionerId|Fictif|Suivi numérique/)
    expect(
      (await api.post('/api/family/choose', { data: { key: link.key, id: offer.id, index: 0 } })).ok(),
    ).toBeTruthy()
    expect(JSON.stringify(await view())).not.toMatch(/passages|practitionerId|Fictif|Suivi numérique/)
    const visits: Visit[] = await (await api.get(root + '/visits')).json()
    expect(visits.find((v) => v.patientId === second)).toMatchObject({
      chair: 2,
      passages: middle,
      minute: 540,
      length: 30,
      status: 'confirmed',
    })
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
test('Les passages importés s’appliquent aux premières visites en ligne, sans réduire la durée au fauteuil', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!)
  const { api, root } = account
  try {
    const { practitionerId } = await practice(account)
    await page.goto('/app/reprise?vue=visits')
    await button(page, 'Importer les rendez-vous').click()
    await page.getByText('Coller depuis un tableur').click()
    await page
      .getByLabel('Lignes avec en-têtes')
      .fill(
        [
          'N° Super Orto;Date;Heure;Durée;Motif;Fauteuil;Praticien;Passages praticien',
          'P-0001;' + day + ';9h;45;Consultation;1;Cabinet Exemple;09:00-09:10 / 09:35-09:45',
          'P-0002;' + day + ';10h;45;Consultation;1;Cabinet Exemple;10:00-10:10 / 10:35-10:45',
          'P-0003;' + day + ';10h;45;Contrôle;2;Cabinet Exemple;10:10-10:35',
        ].join('\n'),
      )
    await button(page, 'Vérifier le tableau').click()
    await expect(page.getByRole('dialog')).toContainText('3 valides')
    await expect(page.getByRole('dialog')).toContainText('09:00-09:10 / 09:35-09:45')
    await page.getByLabel('Je confirme').check()
    await button(page, 'Importer 3 rendez-vous').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const visits: Visit[] = await (await api.get(root + '/visits')).json()
    expect(visits).toHaveLength(3)
    expect(visits[0].passages).toEqual([
      { start: 0, end: 10 },
      { start: 35, end: 45 },
    ])
    const config = {
      label: 'Cabinet fictif',
      length: 20,
      chair: 2,
      practitionerId,
      delay: 1,
      horizon: 28,
      weekdays: [1],
      window: 'am',
    }
    const publish = async (chair: number, version: number) => {
      const response = await api.put(root + '/booking', {
        data: { settings: { ...config, chair }, published: true, version },
      })
      expect(response.ok()).toBe(true)
      const { slug } = await response.json()
      const data: PublicDesk = await (await api.get('/api/booking/open/' + slug)).json()
      expect(JSON.stringify(data)).not.toMatch(/passages|practitionerId|Fictif|Cabinet Exemple/)
      return data.slots.filter((s) => s.day === day)
    }
    const free = await publish(2, 0)
    expect(free).toContainEqual({ day, minute: 555, length: 20 })
    expect(free.some((s) => s.minute >= 600 && s.minute < 645)).toBeFalsy()
    const busy = await publish(1, 1)
    expect(busy.some((s) => s.minute >= 540 && s.minute < 585)).toBeFalsy()
  } finally {
    await removeTestAccount(account)
  }
})
