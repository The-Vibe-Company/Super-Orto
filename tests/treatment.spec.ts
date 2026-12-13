import { test, expect } from '@playwright/test'
import { button, connect, removeTestAccount, noOverflow } from './fixture'
import { at, today } from '../shared/dates'
import { type CareItem, isPendingItem } from '../shared/treatment'
import { type PatientSummary } from '../shared/models'
import { PDFDocument } from 'pdf-lib'
import { readFile } from 'node:fs/promises'

test('Remises, progression, calendrier du traitement et impression sur téléphone', async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 390, height: 860 })
  const account = await connect(page, baseURL!, true)
  try {
    await page.goto('/app/patients')
    await page.getByRole('button', { name: /Parcours/ }).click()
    await page
      .getByRole('link', { name: /Louise Moreau/ })
      .first()
      .click()
    await expect(page.getByRole('heading', { name: 'Aligneur 8 sur 14' })).toBeVisible()
    await noOverflow(page)
    await button(page, 'Remettre un lot').click()
    const modal = page.getByRole('dialog')
    await expect(modal.getByLabel('Premier aligneur')).toHaveValue('11')
    await modal.getByLabel('Dernier aligneur').fill('13')
    await modal.getByLabel('Arcade').selectOption('Bas')
    await modal.getByLabel('Référence du lot').fill('LOT-FICTIF')
    await button(page, 'Enregistrer la remise').click()
    await expect(page.getByText('En bas · 13')).toBeVisible()
    await page.getByRole('button', { name: /Remises/ }).click()
    await page
      .locator('.care-row')
      .filter({ hasText: 'LOT-FICTIF' })
      .getByRole('button', { name: 'Annuler la remise' })
      .click()
    await button(page, 'Confirmer l’annulation').click()
    await expect(page.getByText('En bas · 10')).toBeVisible()
    await page.getByRole('button', { name: /À venir/ }).click()
    await button(page, 'Valider').first().click()
    await modal.getByRole('checkbox').check()
    await button(page, 'Confirmer la réalisation').click()
    await expect(page.getByRole('heading', { name: 'Aligneur 9 sur 14' })).toBeVisible()
    await page.getByRole('button', { name: /Relever l’étape 10 / }).click()
    await button(page, 'Enregistrer la progression').click()
    await expect(page.getByRole('heading', { name: 'Aligneur 10 sur 14' })).toBeVisible()
    await button(page, 'Programmer').click()
    await modal.getByLabel('Nom de l’étape').fill('Calendrier fictif')
    await modal.getByLabel('Aligneur cible').fill('12')
    await modal.getByLabel('Répéter cette étape').check()
    await modal.getByLabel('Intervalle en jours').fill('8')
    await modal.getByRole('button', { name: 'Programmer', exact: true }).click()
    await expect(page.locator('.care-details b').getByText('Calendrier fictif')).toHaveCount(3)
    const milestones = page.locator('.care-row').filter({ hasText: 'Calendrier fictif' })
    await milestones.first().getByRole('button', { name: 'Décaler' }).click()
    await modal.getByLabel('Nouvelle date').fill(at(today()).plus({ days: 3 }).toISODate()!)
    await modal.getByRole('checkbox').check()
    await modal.getByRole('button', { name: 'Décaler', exact: true }).click()
    await expect(milestones.locator('.care-details').getByText(/Initialement/)).toHaveCount(3)
    await noOverflow(page)
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      button(page, 'Parcours en PDF').click(),
    ])
    const doc = await PDFDocument.load(await readFile(await download.path()))
    expect(doc.getPageCount()).toBeGreaterThan(0)
    await button(page, 'Dossier').click()
    await expect(page.locator('.care-plan').getByText('Aligneur 10 sur 14')).toBeVisible()
  } finally {
    await removeTestAccount(account)
  }
})

test('Un décalage sur le parcours garde les étapes déjà réalisées et refuse les écritures concurrentes', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    const { api, root } = account
    const people: PatientSummary[] = await (await api.get(root + '/patients')).json()
    const p = people.find((p) => p.firstName === 'Louise')!
    const url = root + '/patients/' + p.id + '/care'
    const list = async (): Promise<CareItem[]> => (await api.get(url)).json()
    const items = (await list()).filter(isPendingItem).sort((a, b) => a.day.localeCompare(b.day))
    const [first, second, third] = items
    const complete = {
      action: 'complete',
      version: p.version,
      itemVersion: second.version,
      day: today(),
      advance: false,
    }
    const result = await Promise.all(
      [1, 2].map(() => api.patch(url + '/' + second.id, { data: complete })),
    )
    expect(result.map((r) => r.status()).sort()).toEqual([200, 409])
    const shift = {
      action: 'move',
      version: p.version + 1,
      itemVersion: first.version,
      series: true,
      day: today(),
    }
    expect((await api.patch(url + '/' + first.id, { data: shift })).status()).toBe(200)
    const after = await list()
    expect(after.find((i) => i.id === first.id)?.day).toBe(today())
    expect(after.find((i) => i.id === second.id)?.day).toBe(second.day)
    expect(after.find((i) => i.id === third.id)?.day).toBe(at(third.day).plus({ days: 2 }).toISODate())
    expect(
      (
        await api.patch(url + '/' + first.id, {
          data: {
            action: 'withdraw',
            series: true,
            version: p.version + 2,
            itemVersion: first.version + 1,
          },
        })
      ).status(),
    ).toBe(200)
    const final = await list()
    expect(final.filter(isPendingItem)).toHaveLength(0)
    expect(final.find((i) => i.id === second.id)?.doneOn).toBe(today())
  } finally {
    await removeTestAccount(account)
  }
})
