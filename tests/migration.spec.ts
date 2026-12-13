import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { button, connect, noOverflow, removeTestAccount, register } from './fixture'
import { exportProfiles, parseSheet, reviewSheet } from '../src/lib/csv'
import type { PatientSummary } from '../shared/models'

async function csvFile(page: Page, name: string) {
  const download = page.waitForEvent('download')
  await button(page, name).click()
  return readFile(await (await download).path(), 'utf8')
}

test('Reprise d’un tableur, correction, suivi et recherche par référence', async ({ baseURL, page }) => {
  const account = await connect(page, baseURL!)
  try {
    await page.setViewportSize({ width: 320, height: 740 })
    await page.goto('/app/reprise')
    await button(page, 'Importer les dossiers').click()
    await page.getByText('Coller depuis un tableur').click()
    await page
      .getByLabel('Lignes avec en-têtes')
      .fill(
        'N° patient\tPrénom\tNom\tNaissance\tÉtape actuelle\tNombre d’étapes\tDivers\nt-0550\tAlma\tFictive\t31/02/2011\t2\t8\tne pas exporter\n00072\tAnatole\tDémo\t02/03/2014\t\t\t',
      )
    await button(page, 'Vérifier le tableau').click()
    await expect(page.getByRole('dialog')).toContainText('1 valide · 1 à vérifier')
    expect(await csvFile(page, 'Rapport des erreurs')).toMatch(/date de naissance/i)
    await noOverflow(page)
    await button(page, 'Corriger la ligne 2').click()
    await page
      .getByRole('dialog')
      .last()
      .getByLabel('Date de naissance', { exact: true })
      .fill('28/02/2011')
    await button(page, 'Appliquer à l’aperçu').click()
    await expect(page.getByRole('dialog')).toContainText('2 valides')
    const repaired = await csvFile(page, 'Sauvegarder l’aperçu')
    expect(repaired).not.toContain('ne pas exporter')
    expect(reviewSheet(parseSheet(repaired), []).references).toEqual(['T-0550', '00072'])
    await page.getByLabel('Je confirme').check()
    await button(page, 'Importer 2 dossiers').click()
    const rows = page.locator('.migration-person')
    await expect(rows).toHaveCount(2)
    await expect(rows.first()).toContainText('T-0550')
    await expect(rows.last()).toContainText('00072')
    await noOverflow(page)
    const { api, root } = account
    const profiles: PatientSummary[] = await (await api.get(root + '/patients')).json()
    const first = profiles.find((p) => p.sourceRef === 'T-0550')!
    const runs = await (await api.get(root + '/transfer/runs')).json()
    expect(runs).toMatchObject([{ kind: 'profiles', id: first.importId, total: 2, remaining: 2 }])
    const care = await (await api.get(root + '/patients/' + first.id + '/care')).json()
    expect(care).toMatchObject([{ kind: 'progress', source: 'Import CSV', step: 2, total: 8 }])
    const archive = await (
      await api.post(root + '/transfer/export', { data: { ids: profiles.map((p) => p.id) } })
    ).json()
    const sheet = parseSheet(exportProfiles(archive))
    expect(reviewSheet(sheet, []).references).toEqual(['T-0550', '00072'])
    expect(reviewSheet(sheet, profiles).profiles).toEqual([])
    await page.setViewportSize({ width: 1440, height: 940 })
    await page.locator('.migration-history button').first().click()
    await expect(page.locator('.migration-run-filter')).toContainText('2 dossiers')
    await page.getByLabel('Rechercher une correspondance').fill('t-0550')
    await expect(rows).toHaveCount(1)
    const table = await csvFile(page, 'Tableau CSV')
    expect(table).toContain('T-0550;P-0001;Fictive;Alma;2011-02-28')
    expect(table).not.toContain('00072')
    await button(page, 'Référence de Alma Fictive').click()
    const field = page.getByLabel('Numéro dans l’ancien logiciel')
    await field.fill('00072')
    await button(page, 'Enregistrer').click()
    await expect(page.getByRole('dialog')).toContainText('déjà utilisée')
    await field.fill('NV-44')
    await button(page, 'Enregistrer').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(rows).toHaveCount(0)
    expect(
      (
        await api.patch(root + '/transfer/reference/' + first.id, {
          data: { sourceRef: 'OLD', version: first.version },
        })
      ).status(),
    ).toBe(409)
    await page.goto('/app/patients')
    await page.getByLabel('Rechercher dans les patients').fill('nv-44')
    await expect(page.locator('.pt-row .person')).toHaveCount(1)
    await page.locator('.pt-row .person').click()
    await expect(page.getByText(/NV-44/).first()).toBeVisible()
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})

test('Un seul import gagne en cas de numéro réutilisé et aucun lot incomplet n’est enregistré', async ({
  baseURL,
}) => {
  const account = await register(baseURL!)
  try {
    const { api, root } = account
    const submit = (firstName: string, references: string[]) =>
      api.post(root + '/transfer/import', {
        data: {
          demoOnly: true,
          references,
          profiles: [
            { firstName, lastName: 'Alpha' },
            { firstName, lastName: 'Bêta' },
          ],
        },
      })
    expect((await submit('Gabin', ['X'])).status()).toBe(422)
    expect((await submit('Gabin', ['X', 'x'])).status()).toBe(422)
    const attempts = await Promise.all([
      submit('Luna', ['R24', 'L001']),
      submit('Oscar', ['O001', 'r24']),
    ])
    expect(attempts.map((r) => r.status()).sort()).toEqual([201, 409])
    const patients: PatientSummary[] = await (await api.get(root + '/patients')).json()
    expect(patients).toHaveLength(2)
    expect(patients[0].firstName).toEqual(patients[1].firstName)
    expect(await (await api.get(root + '/transfer/runs')).json()).toHaveLength(1)
  } finally {
    await removeTestAccount(account)
  }
})
