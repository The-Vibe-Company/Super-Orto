import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
import { createHash } from 'node:crypto'
import { PDFDocument } from 'pdf-lib'
import sharp from 'sharp'
import { button, connect, noOverflow, register, removeTestAccount } from './fixture'
import { indexHeader, type ImportedOriginal } from '../shared/documentImport'
import { today } from '../shared/dates'
import type { PatientSummary } from '../shared/models'

async function pdf(name: string) {
  const doc = await PDFDocument.create()
  doc.addPage().drawText(name)
  return Buffer.from(await doc.save())
}
const finger = (data: Buffer) => createHash('sha256').update(data).digest('hex')
const photo = () =>
  sharp({ create: { width: 125, height: 80, channels: 3, background: '#1362cc' } })
    .png()
    .toBuffer()
const description = (
  patient: PatientSummary,
  line: number,
  content: Buffer,
  mime: 'application/pdf' | 'image/png',
): ImportedOriginal => ({
  line,
  patientId: patient.id,
  version: patient.version,
  key: {
    sourceRef: '',
    number: patient.number,
    firstName: patient.firstName,
    lastName: patient.lastName,
    birthDate: patient.birthDate,
  },
  meta: {
    title: 'Essai ' + line,
    category: mime === 'application/pdf' ? 'Compte rendu' : 'Photo',
    date: today(),
  },
  size: content.length,
  mime,
  sha256: finger(content),
})

test('Un lot incomplet, une discordance ou un changement de référence empêche toute écriture. Un seul import simultané passe.', async ({
  baseURL,
}) => {
  const account = await register(baseURL!)
  try {
    const { api, root } = account
    const create = async (firstName: string): Promise<PatientSummary> =>
      (
        await api.post(root + '/patients', {
          data: { firstName, lastName: 'Fictif', birthDate: '2006-02-13' },
        })
      ).json()
    const a = await create('Lou'),
      b = await create('Mai')
    const x = await pdf('Document de demonstration'),
      y = await photo()
    const ra = description(a, 2, x, 'application/pdf'),
      rb = description(b, 3, y, 'image/png')
    const path = root + '/transfer/import/files'
    const upload = (rows: ImportedOriginal[], ...bytes: Buffer[]) =>
      api.post(path, {
        data: Buffer.concat([...indexHeader(rows), ...bytes]),
        headers: { 'Content-Type': 'application/octet-stream' },
      })
    const list = async () => (await api.get(root + '/transfer/runs')).json()
    const index = async () => (await api.get(root + '/transfer/files')).json()
    expect((await upload([ra, rb], x)).status()).toBe(422)
    expect((await upload([ra, { ...rb, sha256: 'f'.repeat(64) }], x, y)).status()).toBe(422)
    expect((await upload([ra, { ...rb, mime: 'application/pdf' }], x, y)).status()).toBe(422)
    expect((await upload([ra, { ...rb, key: { ...rb.key, firstName: 'Lou' } }], x, y)).status()).toBe(
      409,
    )
    expect(
      (await upload([ra, { ...rb, meta: { ...rb.meta, date: '2004-01-01' } }], x, y)).status(),
    ).toBe(409)
    expect(
      (
        await api.patch(root + '/transfer/reference/' + b.id, {
          data: { sourceRef: 'B-056', version: b.version },
        })
      ).status(),
    ).toBe(200)
    expect((await upload([ra, rb], x, y)).status()).toBe(409)
    expect(await list()).toEqual([])
    expect((await index()).files).toEqual([])
    const update = { ...rb, version: b.version + 1, key: { ...rb.key, sourceRef: 'B-056' } }
    const both = await Promise.all([upload([ra, update], x, y), upload([ra, update], x, y)])
    expect(both.map((r) => r.status()).sort()).toEqual([201, 409])
    expect((await both.find((r) => r.status() === 409)!.json()).duplicateLines).toEqual([2, 3])
    const runs = await list()
    expect(runs).toHaveLength(1)
    expect(runs[0]).toMatchObject({ kind: 'files', total: 2, remaining: 2 })
    const details: { patientId: string; id: string }[] = await (
      await api.get(root + '/transfer/runs/' + runs[0].id)
    ).json()
    expect(details.map((d) => d.patientId).sort()).toEqual([a.id, b.id].sort())
    const records = await index()
    expect(records.usage).toBe(x.length + y.length)
    expect(records.files).toContainEqual({ patientId: a.id, sha256: finger(x) })
    for (const [patient, content] of [
      [a, x],
      [b, y],
    ] as const) {
      const path =
        root +
        '/patients/' +
        patient.id +
        '/files/' +
        details.find((d) => d.patientId === patient.id)!.id
      const raw = await api.get(path + '/original')
      expect(finger(await raw.body())).toBe(finger(content))
      if (patient === b) expect((await api.get(path + '/preview')).status()).toBe(200)
    }
    const duplicate = await upload([{ ...ra, meta: { ...ra.meta, title: 'Nouveau titre' } }], x)
    expect(duplicate.status()).toBe(409)
    expect(
      (
        await api.delete(
          root + '/patients/' + a.id + '/files/' + details.find((d) => d.patientId === a.id)!.id,
          { data: { version: 1 } },
        )
      ).status(),
    ).toBe(200)
    expect((await list())[0].remaining).toBe(1)
    expect((await upload([ra], x)).status()).toBe(201)
  } finally {
    await removeTestAccount(account)
  }
})

async function open(page: Page) {
  await page.goto('/app/reprise?vue=files')
  await button(page, 'Importer les documents').click()
  await expect(page.locator('.oi-sky')).toBeVisible()
}
const choose = (page: Page) => page.getByLabel('Choisir les documents', { exact: true })
async function verifyLayout(page: Page) {
  await noOverflow(page)
  const over = await page
    .locator('.modal[open] .modal-body')
    .evaluateAll((nodes) => nodes.filter((n) => n.scrollWidth > n.clientWidth + 1).length)
  expect(over).toBe(0)
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect
    .soft(audit.violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]))
    .toEqual([])
}
const consent = (page: Page) => page.getByLabel(/Ces documents sont fictifs/)
const classify = (page: Page, n: number) =>
  button(page, 'Classer ' + n + ' document' + (n > 1 ? 's' : ''))
test('Le kit est vérifiable hors envoi, le STL local est manipulable, une nouvelle lecture détecte les trois doublons', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    let transfers = 0
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().endsWith('/transfer/import/files')) transfers++
    })
    await open(page)
    await verifyLayout(page)
    const download = page.waitForEvent('download')
    await button(page, 'Exemple ZIP').click()
    const sample = await download
    const path = test.info().outputPath('super-orto-documents.zip')
    await sample.saveAs(path)
    const zip = unzipSync(await readFile(path))
    expect(Object.keys(zip).sort()).toEqual([
      'accueil.pdf',
      'aligneur.webp',
      'arcade.stl',
      'documents.csv',
    ])
    expect(strFromU8(zip['documents.csv'])).not.toContain('Martin')
    await choose(page).setInputFiles(path)
    await expect(page.locator('.oi-line.ready.selected')).toHaveCount(3)
    await verifyLayout(page)
    await page.getByRole('button', { name: /Ligne 2 ·/ }).click()
    await expect(page.locator('.oi-preview canvas')).toBeVisible({ timeout: 15000 })
    await button(page, 'Profil').click()
    await button(page, 'Maillage').click()
    await verifyLayout(page)
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: /Ligne 3 ·/ }).click()
    await expect
      .poll(() =>
        page.locator('.oi-preview img').evaluate((img) => (img as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(100)
    await page.keyboard.press('Escape')
    await button(page, 'Vérifier le lot').click()
    await expect(page.locator('.oi-groups section')).toHaveCount(2)
    await expect(page.locator('.oi-commit')).toContainText('visible par les assistants')
    await expect(classify(page, 3)).toBeDisabled()
    await consent(page).check()
    await verifyLayout(page)
    expect(transfers).toBe(0)
    await classify(page, 3).click()
    await button(page, 'Voir le lot').click()
    expect(transfers).toBe(1)
    await expect(page.getByRole('heading', { name: 'Documents importés' })).toBeVisible()
    await expect(page.locator('.migration-detail a')).toHaveCount(3)
    await page.getByRole('link', { name: /Arcade supérieure/ }).click()
    await expect(page.locator('.model-render canvas')).toBeVisible({ timeout: 15000 })
    await open(page)
    await button(page, 'Essayer avec 3 documents').click()
    await expect(page.locator('.oi-line.duplicate')).toHaveCount(3)
    await expect(button(page, 'Vérifier le lot')).toBeDisabled()
    expect(transfers).toBe(1)
  } finally {
    await removeTestAccount(account)
  }
})

test('Un ZIP émis par un autre cabinet retrouve les patients renumérotés et impose la relecture si une fiche a changé', async ({
  page,
  baseURL,
}) => {
  const original = await register(baseURL!)
  let data: Buffer
  try {
    expect((await original.api.post(original.root + '/examples', { data: {} })).status()).toBe(201)
    const response = await original.api.post(original.root + '/transfer/archive', {
      data: { includeFiles: true, patientId: null, confirmed: true },
    })
    expect(response.status()).toBe(200)
    data = await response.body()
  } finally {
    await removeTestAccount(original)
  }
  const archive = unzipSync(data)
  const files: { patient_id: string; id: string }[] = JSON.parse(
    strFromU8(archive['donnees/patient_files.json']),
  )
  const people: {
    id: string
    number: number
    profile: { firstName: string; lastName: string; birthDate: string }
  }[] = JSON.parse(strFromU8(archive['donnees/patients.json']))
  const sources = people
    .filter((p) => files.some((f) => f.patient_id === p.id))
    .sort((a, b) => b.number - a.number)
  expect(sources).toHaveLength(2)
  expect(sources[1].number).toBe(1)
  const copy = await connect(page, baseURL!)
  try {
    const { api, root } = copy
    const profiles = sources.map(({ profile: { firstName, lastName, birthDate } }) => ({
      firstName,
      lastName,
      birthDate,
    }))
    expect(
      (await api.post(root + '/transfer/import', { data: { demoOnly: true, profiles } })).status(),
    ).toBe(201)
    const dest: PatientSummary[] = await (await api.get(root + '/patients')).json()
    const d = dest.find((p) => p.number === 1)!
    expect(d.firstName).not.toBe(profiles[1].firstName)
    await open(page)
    await choose(page).setInputFiles({ name: 'copie.zip', mimeType: 'application/zip', buffer: data })
    await expect(page.locator('.oi-source')).toContainText('Copie Super Orto')
    await expect(page.locator('.oi-line.ready.selected')).toHaveCount(4)
    for (const [i, f] of files.entries()) {
      const p = people.find((p) => p.id === f.patient_id)!
      const row = page.locator('.oi-target').nth(i)
      await expect(row).toContainText(p.profile.firstName)
      await expect(row).not.toContainText('P-' + String(p.number).padStart(4, '0'))
    }
    await button(page, 'Vérifier le lot').click()
    await consent(page).check()
    expect(
      (
        await api.patch(root + '/transfer/reference/' + d.id, {
          data: { sourceRef: 'NOUVELLE-REF', version: d.version },
        })
      ).status(),
    ).toBe(200)
    await expect(page.locator('.oi-commit .warning-line')).toContainText('ont changé', {
      timeout: 14000,
    })
    await expect(classify(page, 4)).toBeDisabled()
    await button(page, 'Relire le lot').click()
    await button(page, 'Relire les dossiers').click()
    await expect(page.locator('.oi-line.selected')).toHaveCount(0)
    await expect(page.locator('.oi-target').filter({ hasText: 'NOUVELLE-REF' })).toHaveCount(2)
    await button(page, 'Sélectionner un lot').click()
    await button(page, 'Vérifier le lot').click()
    await consent(page).check()
    await classify(page, 4).click()
    await expect(button(page, 'Voir le lot')).toBeEnabled()
    const index: { files: { sha256: string; patientId: string }[] } = await (
      await api.get(root + '/transfer/files')
    ).json()
    expect(index.files).toHaveLength(4)
    for (const f of files) {
      const file = Object.keys(archive).find((n) => n.includes('/' + f.id + '.'))!
      const person = sources.find((p) => p.id === f.patient_id)!.profile
      const destination = dest.find(
        (p) => p.firstName === person.firstName && p.lastName === person.lastName,
      )!
      expect(index.files).toContainEqual({
        sha256: finger(Buffer.from(archive[file])),
        patientId: destination.id,
      })
    }
    expect(await (await api.get(root + '/visits')).json()).toEqual([])
    for (const p of dest) {
      const patient = await (await api.get(root + '/patients/' + p.id)).json()
      expect(patient.notes).toHaveLength(0)
    }
  } finally {
    await removeTestAccount(copy)
  }
})

test('Sur téléphone, corriger une pièce exige un nouveau choix. Les lignes en défaut, le nom du fichier et le document décoché ne sont pas envoyés', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!)
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    const { api, root } = account
    const profiles = [
      { firstName: 'Alma', lastName: 'Exemple', birthDate: '2011-07-14' },
      { firstName: 'Pia', lastName: 'Modèle', birthDate: '2012-01-08' },
    ]
    expect(
      (await api.post(root + '/transfer/import', { data: { demoOnly: true, profiles } })).status(),
    ).toBe(201)
    const raw = await pdf('Document local'),
      skip = await photo()
    const table = [
      'N° Super Orto;Fichier;Date;Catégorie;Titre',
      'P-0001;a.png;2026-01-01;Photo;Vue une',
      'P-0001;a.png;2026-01-02;Photo;Doublon',
      'P-0524;local-only-887.pdf;2010-03-16;Administratif;À rattacher',
      'P-0002;absent.pdf;2026-01-02;Administratif;Manquant',
    ].join('\n')
    await open(page)
    await verifyLayout(page)
    await choose(page).setInputFiles([
      { name: 'documents.csv', mimeType: 'text/csv', buffer: Buffer.from(table) },
      { name: 'a.png', mimeType: 'image/png', buffer: skip },
      { name: 'local-only-887.pdf', mimeType: 'application/pdf', buffer: raw },
    ])
    await expect(page.locator('.oi-line.selected')).toHaveCount(1)
    await expect(page.locator('.oi-line.duplicate')).toHaveCount(1)
    await expect(page.locator('.oi-line.missing')).toHaveCount(1)
    await expect(page.locator('.oi-line.review')).toHaveCount(1)
    await verifyLayout(page)
    const download = page.waitForEvent('download')
    await button(page, 'Rapport CSV').click()
    const path = test.info().outputPath('motifs.csv')
    await (await download).saveAs(path)
    const report = await readFile(path, 'utf8')
    expect(report).toContain('Motif')
    expect(report).toContain('introuvable')
    expect(report).not.toMatch(/local-only|absent\.pdf|Alma|Pia|rattacher|P-0001/)
    await button(page, 'Tout décocher').click()
    await page.getByRole('button', { name: /À vérifier 2/ }).click()
    await page.getByRole('button', { name: /Ligne 4 ·/ }).click()
    await page.getByLabel('Choisir un patient').fill('Pia')
    await page
      .locator('.picker-options')
      .getByRole('button', { name: /Pia Modèle/ })
      .click()
    await expect(page.locator('.oi-inspect .warning-line')).toContainText('antérieure')
    await page.getByLabel('Date du document').fill('2026-03-14')
    await page.getByLabel('Titre du document').fill('Lettre de démonstration')
    const apply = button(page, 'Appliquer à cette ligne')
    await expect(apply).toBeDisabled()
    await page.getByLabel(/J’ai vérifié le rattachement/).check()
    await verifyLayout(page)
    await apply.click()
    const check = page.getByLabel('Inclure la ligne 4')
    await expect(check).not.toBeChecked()
    await expect(button(page, 'Vérifier le lot')).toBeDisabled()
    await check.check()
    await button(page, 'Vérifier le lot').click()
    await expect(page.locator('.oi-groups')).toContainText('Pia Modèle')
    await expect(page.locator('.oi-commit')).toContainText('3 lignes hors sélection')
    await verifyLayout(page)
    await consent(page).check()
    // Playwright's postDataBuffer omits file-backed bodies. Inspect this
    // synthetic lot at the File boundary and keep the real request unchanged.
    const observed = await page.evaluateHandle(() => {
      const result: { lot?: Blob } = {}
      const send = window.fetch
      window.fetch = (input, init) => {
        if (
          typeof input === 'string' &&
          input.endsWith('/transfer/import/files') &&
          init?.body instanceof Blob
        ) {
          result.lot = init.body
          window.fetch = send
        }
        return send(input, init)
      }
      return result
    })
    await classify(page, 1).click()
    await expect(button(page, 'Voir le lot')).toBeEnabled()
    const data = Buffer.from(
      await observed.evaluate(async ({ lot }) => Array.from(new Uint8Array(await lot!.arrayBuffer()))),
    )
    expect(data.includes(raw)).toBe(true)
    expect(data.includes(skip)).toBe(false)
    expect(data.includes('local-only-887')).toBe(false)
    await observed.dispose()
    const target: PatientSummary[] = await (await api.get(root + '/patients')).json()
    expect((await (await api.get(root + '/transfer/files')).json()).files).toEqual([
      { sha256: finger(raw), patientId: target.find((p) => p.firstName === 'Pia')!.id },
    ])
    await expect(page.locator('.oi-line.ready')).toHaveCount(1)
  } finally {
    await removeTestAccount(account)
  }
})
