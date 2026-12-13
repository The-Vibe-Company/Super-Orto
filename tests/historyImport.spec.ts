import { test, expect, type Page } from '@playwright/test'
import { now } from '../shared/dates'
import type { PatientSummary } from '../shared/models'
import { reviewNotes, reviewVisits, parseNotes, parseVisits } from '../src/lib/historyCsv'
import { button, connect, register, noOverflow, removeTestAccount } from './fixture'

async function patients({ api, root }: Awaited<ReturnType<typeof register>>): Promise<PatientSummary[]> {
  const result = await api.post(root + '/transfer/import', {
    data: {
      demoOnly: true,
      profiles: [
        { firstName: 'Alma', lastName: 'Exemple', birthDate: '2011-07-14' },
        { firstName: 'Léo', lastName: 'Noël', birthDate: '2015-02-01' },
      ],
      references: ['AZ-120', 'AZ-121'],
    },
  })
  expect(result.status()).toBe(201)
  return (await api.get(root + '/patients')).json()
}
async function paste(page: Page, label: string, raw: string) {
  await button(page, label).click()
  await page.getByText('Coller depuis un tableur').click()
  await page.getByLabel('Lignes avec en-têtes').fill(raw)
  await button(page, 'Vérifier le tableau').click()
}
async function finish(page: Page, label: string) {
  await page.getByLabel('Je confirme').check()
  await button(page, label).click()
}
const csv = 'N° patient;Date;Note;Catégorie;Auteur\nAZ-120;16/05/2023;Exemple fictif A;Bilan;Dr Exemple'
const next = now().startOf('week').plus({ weeks: 2 }).toISODate()!
const slots =
  'N° patient;Date;Heure;Durée;Motif;Fauteuil;Statut\nAZ-120;15/02/2023;09h45;30;Aligneurs;1;Terminé\nAZ-121;' +
  next +
  ';10:15;20;Contrôle;1;Confirmé'
test('Notes, doublon partiel, agenda, détail des imports et rattachement au bon dossier', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!)
  try {
    const { api, root } = account
    const profiles = await patients(account)
    const alma = profiles.find((p) => p.firstName === 'Alma')!
    const leo = profiles.find((p) => p.firstName === 'Léo')!
    const notes = async (id: string) => (await (await api.get(root + '/patients/' + id)).json()).notes
    await page.setViewportSize({ width: 390, height: 850 })
    await page.goto('/app/reprise')
    await button(page, 'Notes').click()
    await paste(page, 'Importer les notes', csv)
    await finish(page, 'Importer 1 note')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await notes(alma.id)).toMatchObject([
      { body: 'Exemple fictif A', author: 'Import CSV · Dr Exemple', date: '2023-05-16' },
    ])
    await paste(page, 'Importer les notes', csv + '\nAZ-121;01/06/2023;Exemple fictif B;Séance;')
    await finish(page, 'Importer 2 notes')
    await expect(page.getByRole('dialog')).toContainText('Cette note existe déjà dans le dossier')
    expect(await notes(leo.id)).toEqual([])
    await page.getByLabel('Ignorer les').check()
    await finish(page, 'Importer 1 note')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await notes(leo.id)).toMatchObject([{ body: 'Exemple fictif B', author: 'Import CSV' }])
    await page.locator('.migration-history button').first().click()
    await expect(page.getByRole('dialog')).toContainText('Léo Noël')
    await noOverflow(page)
    await page.locator('.migration-detail a').click()
    await expect(page).toHaveURL(new RegExp(leo.id + '\\?onglet=notes'))
    await expect(page.getByText('Exemple fictif B')).toBeVisible()
    await page.goto('/app/reprise')
    await button(page, 'Rendez-vous').click()
    await paste(page, 'Importer les rendez-vous', slots)
    await expect(page.getByRole('dialog')).toContainText('2 valides')
    await noOverflow(page)
    await finish(page, 'Importer 2 rendez-vous')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.locator('.migration-history button').first().click()
    await expect(page.locator('.migration-detail a')).toHaveCount(2)
    await page.getByLabel('Rechercher dans cet import').fill('az-121')
    await expect(page.locator('.migration-detail a')).toHaveCount(1)
    await expect(page.locator('.migration-detail a')).toContainText('Contrôle · Confirmé')
    await page.locator('.migration-detail a').click()
    await expect(page).toHaveURL(new RegExp(leo.id + '\\?onglet=rdv'))
    await expect(page.getByText('Contrôle').first()).toBeVisible()
    const visits = await (await api.get(root + '/visits')).json()
    expect(visits).toMatchObject([
      {
        patientId: alma.id,
        day: '2023-02-15',
        minute: 585,
        arrivedAt: null,
        startedAt: null,
        endedAt: null,
        status: 'done',
      },
      { patientId: leo.id, day: next, minute: 615, status: 'confirmed' },
    ])
    const runs = await (await api.get(root + '/transfer/runs')).json()
    expect(runs.map((r: { remaining: number }) => r.remaining)).toEqual([2, 1, 1, 2])
    const detail = await (await api.get(root + '/transfer/runs/' + runs[1].id)).json()
    expect(detail[0].body).toBeUndefined()
    expect(detail).toMatchObject([{ patientId: leo.id, kind: 'Séance', sourceAuthor: null }])
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})

test('Un conflit à la dernière ligne ou une identité périmée annule tout le lot, les doublons en parallèle sont refusés', async ({
  baseURL,
}) => {
  const account = await register(baseURL!)
  try {
    const { api, root } = account
    const profiles = await patients(account)
    const clinic = await (await api.get(root)).json()
    const submit = (kind: string, rows: unknown[]) =>
      api.post(root + '/transfer/import/' + kind, { data: { demoOnly: true, rows } })
    const visits = reviewVisits(parseVisits(slots), profiles, clinic, []).map((r) => r.record!)
    const [past, future] = visits
    const note = reviewNotes(parseNotes(csv), profiles)[0].record!
    const reservation = await api.post(root + '/visits', {
      data: { slot: { ...future.slot, patientId: past.patientId } },
    })
    expect(reservation.status()).toBe(201)
    expect((await submit('visits', visits)).status()).toBe(409)
    expect(await (await api.get(root + '/visits')).json()).toHaveLength(1)
    expect((await submit('visits', [{ ...past, status: 'confirmed' }])).status()).toBe(409)
    expect((await submit('visits', [{ ...past, patientId: future.patientId }])).status()).toBe(422)
    const attempts = await Promise.all([submit('visits', [past]), submit('visits', [past])])
    expect(attempts.map((r) => r.status()).sort()).toEqual([201, 409])
    expect(
      (await submit('notes', [{ ...note, key: { ...note.key, sourceRef: 'AZ-121' } }])).status(),
    ).toBe(409)
    const twice = await Promise.all([submit('notes', [note]), submit('notes', [note])])
    expect(twice.map((r) => r.status()).sort()).toEqual([201, 409])
    expect(await twice.find((r) => r.status() === 409)!.json()).toMatchObject({ duplicateLines: [2] })
    expect(
      (
        await api.patch(root + '/transfer/reference/' + note.patientId, {
          data: { version: note.version, sourceRef: 'CHANGED' },
        })
      ).status(),
    ).toBe(200)
    expect(
      (await submit('notes', [{ ...note, note: { ...note.note, body: 'Sans doublon' } }])).status(),
    ).toBe(409)
    expect(await (await api.get(root + '/transfer/runs')).json()).toHaveLength(3)
  } finally {
    await removeTestAccount(account)
  }
})
