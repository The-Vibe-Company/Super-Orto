import { test, expect } from '@playwright/test'
import { createHash } from 'node:crypto'
import { unzipSync, strFromU8 } from 'fflate'
import type { PatientSummary } from '../shared/models'
import { register, removeTestAccount, button, connect, noOverflow } from './fixture'
import { parseSheet, reviewSheet } from '../src/lib/csv'

interface FileEntry {
  name: string
  bytes: number
  sha256: string
  records?: number
}
interface Manifest {
  scope: string
  files: FileEntry[]
  includeFiles: boolean
  patientId: string | null
  summary: { patients: number; appointments: number; documents: number; bytes: number }
}
function inspect(data: Buffer) {
  const files = unzipSync(new Uint8Array(data))
  const manifest: Manifest = JSON.parse(strFromU8(files['manifeste.json']))
  expect(manifest.files.length).toBe(Object.keys(files).length - 1)
  for (const entry of manifest.files) {
    const value = files[entry.name]
    expect(value.byteLength).toBe(entry.bytes)
    expect(createHash('sha256').update(value).digest('hex')).toBe(entry.sha256)
    if (entry.name.endsWith('.json')) {
      const text = strFromU8(value)
      expect(JSON.parse(text)).toHaveLength(entry.records!)
      expect(text).not.toMatch(/"(digest|token|keyHash|backupCodes|slug|password)"\s*:/)
    }
  }
  return { files, manifest }
}
test('Exporter le cabinet et un seul dossier, contrôler les empreintes des fichiers et retrouver les profils', async ({
  baseURL,
}) => {
  const a = await register(baseURL!)
  try {
    const { root, api } = a
    expect((await api.post(root + '/examples', { data: {} })).status()).toBe(201)
    const people: PatientSummary[] = await (await api.get(root + '/patients')).json()
    const louise = people.find((p) => p.firstName === 'Louise')!
    const getArchive = async (patientId: string | null, includeFiles: boolean) => {
      const response = await api.post(root + '/transfer/archive', {
        data: { patientId, includeFiles, confirmed: true },
      })
      expect(response.status()).toBe(200)
      expect(response.headers()['content-type']).toContain('application/zip')
      return inspect(await response.body())
    }
    const all = await getArchive(null, true)
    expect(all.manifest.scope).toBe('clinic')
    expect(all.manifest.summary.patients).toBe(16)
    expect(all.manifest.summary.documents).toBe(4)
    const names = Object.keys(all.files)
    expect(names.filter((n) => n.startsWith('pieces/patients/'))).toHaveLength(4)
    expect(names).toContain('donnees/expenses.json')
    expect(JSON.parse(strFromU8(all.files['donnees/households.json']))).toHaveLength(1)
    expect(JSON.parse(strFromU8(all.files['donnees/household_patients.json']))).toHaveLength(2)
    const jade = people.find((p) => p.firstName === 'Jade')!
    const family = await getArchive(jade.id, false)
    expect(family.files['donnees/households.json']).toBeUndefined()
    const attached = JSON.parse(strFromU8(family.files['donnees/household_patients.json']))
    expect(attached).toHaveLength(1)
    expect(attached[0].patient_id).toBe(jade.id)
    expect(names).toContain('donnees/clinic_members.json')
    const csv = strFromU8(all.files['tableurs/patients.csv'])
    const complete = reviewSheet(parseSheet(csv), [])
    expect(complete.profiles).toHaveLength(16)
    const single = await getArchive(louise.id, true)
    expect(single.manifest.scope).toBe('patient')
    expect(single.manifest.patientId).toBe(louise.id)
    expect(single.manifest.summary.patients).toBe(1)
    expect(single.files['donnees/expenses.json']).toBeUndefined()
    const docs = Object.keys(single.files).filter((n) => n.startsWith('pieces/'))
    expect(docs).toHaveLength(2)
    for (const n of docs) {
      expect(n).toContain('patients/' + louise.id + '/')
      const id = n.split('/').pop()!.split('.')[0]
      const original = await api.get(root + '/patients/' + louise.id + '/files/' + id + '/original')
      expect(Buffer.from(single.files[n]).equals(await original.body())).toBe(true)
    }
    for (const name of Object.keys(single.files).filter((n) => n.startsWith('donnees/'))) {
      for (const row of JSON.parse(strFromU8(single.files[name]))) {
        if ('patient_id' in row) expect(row.patient_id).toBe(louise.id)
      }
    }
    const light = await getArchive(louise.id, false)
    expect(Object.keys(light.files).filter((n) => n.startsWith('pieces/'))).toEqual([])
    expect(JSON.parse(strFromU8(light.files['donnees/patient_files.json']))).toHaveLength(2)
    const events = await (await api.get(root + '/activity')).json()
    expect(events.filter((e: { action: string }) => e.action.includes('Export du'))).toHaveLength(4)
  } finally {
    await removeTestAccount(a)
  }
})
test('Télécharger une archive depuis les paramètres et le dossier sur téléphone', async ({
  baseURL,
  page,
}) => {
  const a = await connect(page, baseURL!, true)
  try {
    await page.setViewportSize({ width: 320, height: 820 })
    await page.goto('/app/parametres?onglet=donnees')
    const get = button(page, 'Télécharger le ZIP')
    await expect(get).toBeDisabled()
    await page.getByLabel('Inclure les originaux', { exact: false }).uncheck()
    await page.getByLabel('Je conserverai', { exact: false }).check()
    const dl = page.waitForEvent('download')
    await get.click()
    const { readFile } = await import('node:fs/promises')
    const all = inspect(await readFile(await (await dl).path()))
    expect(all.manifest.scope).toBe('clinic')
    expect(all.manifest.includeFiles).toBe(false)
    await noOverflow(page)
    await button(page, 'Un seul dossier').click()
    await page.getByLabel('Rechercher un dossier à exporter').fill('Jade')
    await page.getByRole('button', { name: /Jade Martin/ }).click()
    await expect(page.locator('.archive-who')).toContainText('P-0001')
    await expect(get).toBeDisabled()
    await noOverflow(page)
    await page.goto('/app/patients')
    await page.getByRole('link', { name: /Jade Martin/ }).click()
    await button(page, 'Historique').click()
    await button(page, 'Exporter ce dossier').click()
    await page.getByLabel('Je conserverai', { exact: false }).check()
    await noOverflow(page)
    const single = page.waitForEvent('download')
    await get.click()
    const { manifest } = inspect(await readFile(await (await single).path()))
    expect(manifest.patientId).toBe(new URL(page.url()).pathname.split('/').pop())
    expect(manifest.summary.documents).toBe(2)
    await expect(page.getByRole('dialog')).toHaveCount(0)
  } finally {
    await removeTestAccount(a)
  }
})
test('Les archives comportant plusieurs lots de lecture conservent toutes les lignes', async ({
  baseURL,
}) => {
  test.skip(!/^http:\/\/127\.0\.0\.1:/.test(baseURL!), 'Vérification de volume locale')
  const a = await register(baseURL!)
  try {
    const profiles = Array.from({ length: 207 }, (_, i) => ({
      firstName: 'Exemple',
      lastName: 'Fictif ' + i,
      comment: 'Texte sur deux lignes\nSuite de la démonstration',
    }))
    expect(
      (await a.api.post(a.root + '/transfer/import', { data: { profiles, demoOnly: true } })).status(),
    ).toBe(201)
    const zip = await a.api.post(a.root + '/transfer/archive', {
      data: { patientId: null, includeFiles: true, confirmed: true },
    })
    expect(zip.status()).toBe(200)
    const { manifest, files } = inspect(await zip.body())
    expect(manifest.summary.patients).toBe(207)
    expect(reviewSheet(parseSheet(strFromU8(files['tableurs/patients.csv'])), []).profiles).toHaveLength(
      207,
    )
  } finally {
    await removeTestAccount(a)
  }
})
