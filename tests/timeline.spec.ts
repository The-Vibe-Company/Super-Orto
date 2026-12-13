import { readFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'
import { test, expect, type Page } from '@playwright/test'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { now } from '../shared/dates'
import type { PatientSummary } from '../shared/models'
import type { FileLibrary } from '../shared/media'
import type { Visit } from '../shared/planning'

type Cabinet = Awaited<ReturnType<typeof connect>>
async function louise(a: Cabinet) {
  const people: PatientSummary[] = await (await a.api.get(a.root + '/patients')).json()
  const p = people.find((p) => p.firstName === 'Louise')!
  const path = '/patients/' + p.id
  return { patient: p, base: a.root + path, route: '/app' + path + '?onglet=historique' }
}
const heading = (page: Page) => page.locator('.trace-chart')

test('La chronologie retrouve le schéma et l’annotation dans leur version exacte, puis le bon endroit dans le fil', async ({
  baseURL,
  page,
}) => {
  const a = await connect(page, baseURL!, true)
  try {
    const { base } = await louise(a)
    const path = base + '/files'
    const { files }: FileLibrary = await (await a.api.get(path)).json()
    const file = files[0]
    for (let rev = 1; rev <= 2; rev++) {
      const data = {
        version: file.version + rev - 1,
        drawing: {
          title: 'Repère ' + rev,
          notes: 'Dessin ' + rev,
          marks: [{ kind: 'pin', color: 'Bleu', width: 2, caption: 'A', points: [[5000, 5000]] }],
        },
      }
      expect((await a.api.post(path + '/' + file.id + '/annotations', { data })).status()).toBe(201)
    }
    await page.setViewportSize({ width: 1440, height: 950 })
    await page.goto('/app')
    await expect(button(page, 'Nouveau patient')).toBeVisible()
    await page.keyboard.press('Control+k')
    const field = page.getByRole('textbox', { name: 'Recherche rapide' })
    await field.fill('Chronologie Louise')
    await field.press('Enter')
    await expect(heading(page)).toBeVisible()
    await noOverflow(page)
    const care = page.locator('.trace-sections .trace-treatment')
    await care.click()
    const chart = page.locator('[data-spot^="chart/"] a').filter({ hasText: 'Version 1 ' })
    await chart.click()
    await expect(page.getByRole('slider', { name: 'Version affichée' })).toHaveValue('1')
    await expect(page.locator('.chart-playback')).toContainText('Lecture seule')
    const back = button(page, 'Retour à la chronologie')
    await back.click()
    await expect(care).toHaveAttribute('aria-pressed', 'true')
    await expect(chart).toBeFocused()
    await expect(chart).toBeInViewport()
    await page.locator('.trace-sections .trace-files').click()
    const photos = page.locator('[data-spot^="file/"] a')
    await expect(photos.locator('img')).toHaveCount(2)
    await photos.first().click()
    await expect(page.getByRole('dialog', { name: 'Visionneuse' })).toBeVisible()
    await page.keyboard.press('Escape')
    await back.click()
    await expect(photos.first()).toBeFocused()
    const annotated = page.locator('[data-spot^="annotation/"] a').filter({ hasText: 'Repère 1' })
    await annotated.click()
    await expect(page.getByLabel('Historique des annotations')).toHaveValue('1')
    await expect(page).not.toHaveURL(/annotation=|piece=/)
    await page.keyboard.press('Escape')
    await back.click()
    await expect(annotated).toBeFocused()
    await expect(annotated).toBeInViewport()
    await button(page, 'Journal des actions').click()
    await expect(page.locator('.trace-panel')).toContainText('Les 100 dernières actions')
    await expect(button(page, 'Exporter ce dossier')).toBeVisible()
  } finally {
    await removeTestAccount(a)
  }
})
test('Mobile · filtrer par mois et contenu, contrôler la sélection puis imprimer avec ou sans identité et texte', async ({
  baseURL,
  page,
}, info) => {
  const a = await connect(page, baseURL!, true)
  try {
    const { base, route } = await louise(a)
    const data = {
      category: 'Séance',
      date: '2023-02-13',
      title: 'Transmission de février',
      body: 'Pochette émeraude à présenter lundi.',
    }
    expect((await a.api.post(base + '/notes', { data })).status()).toBe(201)
    await page.setViewportSize({ width: 320, height: 730 })
    await page.goto(route)
    await expect(heading(page)).toBeVisible()
    const firstBar = page.locator('.trace-bars button:enabled').first()
    await firstBar.click()
    await expect(firstBar).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.trace-point')).toHaveCount(1)
    await noOverflow(page)
    await firstBar.click()
    await button(page, 'Dates').click()
    await page.getByLabel('Du', { exact: true }).fill('2023-02-01')
    await page.getByLabel('Au', { exact: true }).fill('2023-02-28')
    await noOverflow(page)
    await page.getByRole('searchbox', { name: 'Rechercher dans la chronologie' }).fill('emeraude')
    await expect(page.locator('.trace-point')).toHaveCount(1)
    await page.locator('.trace-point').click()
    await expect(page.getByRole('dialog', { name: 'Note de suivi' })).toContainText(data.body)
    await page.keyboard.press('Escape')
    await page.setViewportSize({ width: 360, height: 780 })
    for (const named of [false, true]) {
      await button(page, 'Synthèse PDF').click()
      await noOverflow(page)
      const name = page.getByLabel('Ajouter le nom et la date de naissance du patient')
      const text = page.getByLabel('Ajouter le texte complet des notes sélectionnées')
      await expect(name).not.toBeChecked()
      await expect(text).not.toBeChecked()
      await button(page, 'Tout décocher').click()
      await expect(button(page, 'Télécharger (0)')).toBeDisabled()
      await button(page, 'Tout cocher').click()
      if (named) {
        await name.check()
        await text.check()
      }
      const download = page.waitForEvent('download')
      await button(page, 'Télécharger (1)').click()
      const pdf = await download
      expect(pdf.suggestedFilename()).toMatch(/^chronologie-P-\d+\.pdf$/)
      await pdf.saveAs(info.outputPath(named ? 'complete.pdf' : 'synthese.pdf'))
      await expect(page.getByRole('dialog')).toHaveCount(0)
    }
    await button(page, 'Réinitialiser').click()
    await expect(page.locator('.trace-range')).toHaveCount(0)
    await expect(page.locator('.trace-point').nth(1)).toBeVisible()
    await noOverflow(page)
  } finally {
    await removeTestAccount(a)
  }
})
test('Deux fenêtres · une confirmation pendant la préparation de la synthèse demande une nouvelle relecture', async ({
  baseURL,
  page,
}) => {
  const a = await connect(page, baseURL!, true)
  const other = await page.context().newPage()
  try {
    const { patient, route } = await louise(a)
    const day = now().startOf('week').plus({ weeks: 3 }).toISODate()!
    const slot = { day, minute: 610, length: 35, chair: 1, patientId: patient.id, kind: 'Consultation' }
    const response = await a.api.post(a.root + '/visits', { data: { slot } })
    expect(response.status()).toBe(201)
    const [visit]: Visit[] = await response.json()
    await other.goto('/app/agenda?vue=jour&date=' + day)
    await other.locator('.cal-event').filter({ hasText: 'Louise' }).click()
    await expect(button(other, 'Confirmer')).toBeVisible()
    await page.goto(route)
    await expect(heading(page)).toBeVisible()
    await page.locator('.trace-head button').filter({ hasText: 'Dès demain' }).click()
    const row = page.locator('[data-spot="visit/' + visit.id + '/"]')
    await expect(row).toContainText('10:10')
    await button(page, 'Synthèse PDF').click()
    const download = page.getByRole('button', { name: /Télécharger \(/ })
    await expect(download).toBeEnabled()
    await button(other, 'Confirmer').click()
    await expect(page.getByRole('dialog')).toContainText('Un événement sélectionné a changé', {
      timeout: 12000,
    })
    await expect(download).toBeDisabled()
    await page.keyboard.press('Escape')
    await expect(row).toContainText('Confirmé')
    await row.getByRole('button').click()
    await expect(page.getByRole('dialog')).toContainText('Confirmé')
  } finally {
    await other.close()
    await removeTestAccount(a)
  }
})
test('Deux originaux PDF de même titre et de même date sont distingués depuis le fil', async ({
  baseURL,
  page,
}) => {
  const a = await connect(page, baseURL!, true)
  try {
    const { base, route } = await louise(a)
    const uploaded = []
    for (const name of ['premier', 'second']) {
      const pdf = await PDFDocument.create()
      pdf.addPage().drawText(name)
      const buffer = Buffer.from(await pdf.save())
      const meta = { date: '2023-02-13', title: 'Courrier classé', category: 'Courrier' }
      const response = await a.api.post(base + '/files', {
        data: buffer,
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-File-Info': encodeURIComponent(JSON.stringify(meta)),
        },
      })
      expect(response.status()).toBe(201)
      const { id } = await response.json()
      uploaded.push({ id, buffer })
    }
    await page.goto(route)
    await page.getByRole('searchbox', { name: 'Rechercher dans la chronologie' }).fill('courrier classe')
    await expect(page.locator('.trace-point')).toHaveCount(2)
    for (const { id, buffer } of uploaded) {
      await page.locator('[data-spot="file/' + id + '/"] a').click()
      const modal = page.getByRole('dialog', { name: 'Document PDF' })
      await expect(modal).toContainText('Courrier classé')
      const download = page.waitForEvent('download')
      await modal.getByRole('link', { name: 'Télécharger l’original' }).click()
      expect(await readFile(await (await download).path())).toEqual(buffer)
      await page.keyboard.press('Escape')
      await button(page, 'Retour à la chronologie').click()
      await expect(page.locator('.trace-point')).toHaveCount(2)
    }
  } finally {
    await removeTestAccount(a)
  }
})
