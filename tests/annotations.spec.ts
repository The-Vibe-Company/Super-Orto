import { test, expect, type Page } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { readFile } from 'node:fs/promises'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import type { PatientSummary } from '../shared/models'
import type { FileLibrary } from '../shared/media'
import type { Drawing, PhotoHistory } from '../shared/annotations'

async function trace(page: Page, from: [number, number], to: [number, number]) {
  const canvas = page.locator('.desk-photo canvas')
  await expect(canvas).toBeVisible()
  const b = (await canvas.boundingBox())!
  await page.mouse.move(b.x + from[0] * b.width, b.y + from[1] * b.height)
  await page.mouse.down()
  await page.mouse.move(b.x + to[0] * b.width, b.y + to[1] * b.height, { steps: 10 })
  await page.mouse.up()
}

test('Tracés sur photos, légende, historique indépendant, PDF et original préservé', async ({
  baseURL,
  page,
}) => {
  const a = await connect(page, baseURL!, true)
  try {
    await page.setViewportSize({ width: 1440, height: 960 })
    const people: PatientSummary[] = await (await a.api.get(a.root + '/patients')).json()
    const patient = people.find((p) => p.firstName === 'Louise')!
    const filesPath = a.root + '/patients/' + patient.id + '/files'
    const { files }: FileLibrary = await (await a.api.get(filesPath)).json()
    const path = filesPath + '/' + files[0].id
    const original = await (await a.api.get(path + '/original')).body()
    await page.goto('/app/patients/' + patient.id + '?onglet=documents')
    const edit = page.locator('.annotate-photo').and(page.getByRole('button', { name: files[0].title }))
    await edit.click()
    await trace(page, [0.12, 0.24], [0.31, 0.43])
    await button(page, 'Ellipse').click()
    await button(page, 'Corail').click()
    await trace(page, [0.43, 0.57], [0.6, 0.84])
    await button(page, 'Crayon').click()
    await trace(page, [0.7, 0.32], [0.74, 0.44])
    await button(page, 'Annuler le tracé').click()
    await button(page, 'Rétablir le tracé').click()
    await button(page, 'Repère').click()
    await button(page, 'Bleu').click()
    await trace(page, [0.65, 0.53], [0.65, 0.53])
    await page.getByLabel('Légende 1').fill('Zone de comparaison')
    await page.getByLabel('Nom de la version').fill('Comparaison des modèles')
    await page
      .getByLabel('Observations', { exact: true })
      .fill('Moulage de démonstration avec aligneur.')
    await button(page, 'Masquer les tracés').click()
    await button(page, 'Afficher les tracés').click()
    await page.screenshot({ path: test.info().outputPath('illustration-1440.png') })
    const dl = page.waitForEvent('download')
    await button(page, 'PDF annoté').click()
    const file = await dl
    await file.saveAs(test.info().outputPath('annotations.pdf'))
    const pdf = await PDFDocument.load(await readFile(await file.path()))
    expect(pdf.getTitle()).toBe('Comparaison des modèles')
    expect(pdf.getPageCount()).toBe(1)
    await button(page, 'Enregistrer une version').click()
    await expect(edit).toContainText('V1')
    const history: PhotoHistory = await (await a.api.get(path + '/annotations')).json()
    expect(history.current?.marks.map((m) => m.kind)).toEqual(['arrow', 'ring', 'ink', 'pin'])
    expect(history.current?.marks[3].caption).toBe('Zone de comparaison')
    await edit.click()
    await expect(page.getByLabel('Légende 1')).toHaveValue('Zone de comparaison')
    for (const width of [896, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 820 })
      await noOverflow(page)
      await expect
        .poll(() => page.locator('.modal-body').evaluate((el) => el.scrollWidth - el.clientWidth))
        .toBeLessThanOrEqual(1)
      if (width === 390) await page.screenshot({ path: test.info().outputPath('illustration-390.png') })
    }
    await button(page, 'Effacer les tracés').click()
    await button(page, 'Tout retirer').click()
    await page.getByLabel('Nom de la version').fill('Seconde version')
    await button(page, 'Enregistrer une version').click()
    await expect(edit).toContainText('V2')
    await edit.click()
    await page.getByLabel('Historique des annotations').selectOption('1')
    await expect(page.getByLabel('Légende 1')).toHaveValue('Zone de comparaison')
    await page.getByLabel('Légende 1').fill('Saisie en cours')
    await page.keyboard.press('Escape')
    await expect(button(page, 'Abandonner')).toBeVisible()
    await button(page, 'Abandonner').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect((await (await a.api.get(path + '/original')).body()).equals(original)).toBe(true)
  } finally {
    await removeTestAccount(a)
  }
})

test('Un seul enregistrement au même instant conserve une révision cohérente', async ({ baseURL }) => {
  const { register } = await import('./fixture')
  const a = await register(baseURL!)
  try {
    await a.api.post(a.root + '/examples', { data: {} })
    const people: PatientSummary[] = await (await a.api.get(a.root + '/patients')).json()
    const patient = people.find((p) => p.firstName === 'Jade')!
    const path = a.root + '/patients/' + patient.id + '/files'
    const { files }: FileLibrary = await (await a.api.get(path)).json()
    const data: { drawing: Drawing; version: number } = {
      version: files[0].version,
      drawing: {
        title: 'Suivi',
        notes: '',
        marks: [{ kind: 'pin', color: 'Bleu', width: 2, caption: 'A', points: [[5000, 5000]] }],
      },
    }
    const submit = () => a.api.post(path + '/' + files[0].id + '/annotations', { data })
    const results = await Promise.all([submit(), submit()])
    expect(results.map((r) => r.status()).sort()).toEqual([201, 409])
    const history: PhotoHistory = await (
      await a.api.get(path + '/' + files[0].id + '/annotations')
    ).json()
    expect(history.versions).toHaveLength(1)
  } finally {
    await removeTestAccount(a)
  }
})
test('La planche photo suit les légendes, l’ordre et la dernière annotation avant classement au dossier', async ({
  baseURL,
  page,
}) => {
  const a = await connect(page, baseURL!, true)
  try {
    await page.goto('/app/patients')
    await page.getByRole('link', { name: /Jade Martin/ }).click()
    await button(page, 'Documents').click()
    await page.getByLabel('Rechercher un document').fill('aligneur')
    await expect(page.locator('.files-grid article')).toHaveCount(1)
    await button(page, 'Liste des fichiers').click()
    await button(page, 'Annoter').click()
    await button(page, 'Repère').click()
    await trace(page, [0.49, 0.72], [0.49, 0.72])
    await page.getByLabel('Légende 1').fill('Moulage avec aligneur')
    await button(page, 'Enregistrer une version').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByLabel('Rechercher un document').clear()
    await button(page, 'Galerie').click()
    await button(page, 'Planche photo').click()
    await expect(page.getByLabel('Légende photo 1')).toHaveValue('Moulage fictif')
    await button(page, 'Avancer la photo 2').click()
    await expect(page.getByLabel('Légende photo 1')).toHaveValue('Moulage fictif avec aligneur')
    await page.getByLabel('Légende photo 1').fill('Après')
    await page.getByLabel('Légende photo 2').fill('Avant')
    await page.getByLabel('Inclure les derniers tracés', { exact: false }).check()
    await page.getByLabel('Conserver une copie dans le dossier').check()
    for (const width of [1440, 896, 390, 320]) {
      await page.setViewportSize({ width, height: 820 })
      await noOverflow(page)
      await expect
        .poll(() => page.locator('.modal-body').evaluate((el) => el.scrollWidth - el.clientWidth))
        .toBeLessThanOrEqual(1)
    }
    const downloading = page.waitForEvent('download')
    await button(page, 'Classer et télécharger').click()
    const file = await downloading
    await file.saveAs(test.info().outputPath('planche.pdf'))
    const pdf = await PDFDocument.load(await readFile(await file.path()))
    expect(pdf.getTitle()).toBe('Planche photographique')
    expect(pdf.getPageCount()).toBe(1)
    await expect(page.locator('.files-grid')).toContainText('Planche photographique')
    await noOverflow(page)
  } finally {
    await removeTestAccount(a)
  }
})
