import { test, expect } from '@playwright/test'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { today, formatDay } from '../shared/dates'
import { type Visit } from '../shared/planning'

test('Ordre de passage et changement de dossier sans changer de rubrique', async ({ baseURL, page }) => {
  const a = await connect(page, baseURL!, true)
  try {
    await page.setViewportSize({ width: 390, height: 825 })
    await page.goto('/app/patients')
    await page.getByRole('button', { name: /Patients du jour/ }).click()
    const rows = page.locator('a.pt-row')
    await expect(rows).toHaveCount(10)
    await expect(rows.first()).toContainText('Jade Martin')
    await rows.first().click()
    await button(page, 'Schéma dentaire').click()
    await button(page, 'Dent 11').click()
    await page.getByRole('link', { name: /Patient suivant/ }).click()
    await expect(page.getByRole('heading', { name: 'Sacha Robin' })).toBeVisible()
    await expect(button(page, 'Schéma dentaire')).toHaveAttribute('aria-pressed', 'true')
    await expect(button(page, 'Dent 11')).not.toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: /Patients du jour 2 \/ 10/ }).click()
    await page
      .getByRole('dialog')
      .getByRole('link', { name: /Louise Moreau/ })
      .click()
    await expect(page.getByRole('heading', { name: 'Louise Moreau' })).toBeVisible()
    await button(page, 'Dossier').click()
    await expect(page.locator('.care-visual.aligners')).toContainText('Aligneur 8 sur 14')
    await noOverflow(page)
    await page.goto('/app/patients?groupe=rappel')
    await expect(rows.first()).toBeVisible()
    await expect(rows.locator('.pt-next .call')).toHaveCount(await rows.count())
    await button(page, 'Tout afficher').click()
    await expect(rows).toHaveCount(16)
  } finally {
    await removeTestAccount(a)
  }
})

test('Vue par praticien, déplacement vers une colonne non attribuée et réglages persistants', async ({
  baseURL,
  page,
}) => {
  const a = await connect(page, baseURL!, true)
  try {
    await page.setViewportSize({ width: 1366, height: 900 })
    await page.goto('/app/agenda?vue=jour')
    await button(page, 'Par praticien').click()
    const cols = page.locator('.cal-col')
    await expect(cols).toHaveCount(2)
    await expect(cols.last().locator('.cal-event')).toHaveCount(1)
    await expect(cols.last()).toContainText('Alice Petit')
    const target = button(page, 'Réserver le ' + formatDay(today()) + ' à 13:00 · Sans praticien')
    await cols.first().locator('.cal-event').filter({ hasText: 'Louise Moreau' }).dragTo(target)
    const modal = page.getByRole('dialog')
    await expect(modal.getByLabel('Praticien')).toHaveValue('')
    await modal.getByRole('button', { name: 'Enregistrer', exact: true }).click()
    await expect(cols.last().locator('.cal-event')).toHaveCount(2)
    const visits: Visit[] = await (await a.api.get(a.root + '/visits')).json()
    expect(visits.find((v) => v.day === today() && v.minute === 780)?.practitionerId).toBeNull()
    await button(page, 'Affichage de l’agenda').click()
    await button(page, 'Statut').click()
    await button(page, 'Compact').click()
    await modal.getByLabel(/Masquer les noms/).check()
    await button(page, 'Terminé').click()
    await expect(page.locator('.cal-grid')).not.toContainText('Jade Martin')
    await expect(page.locator('.cal-grid')).toContainText('P-0001')
    await page.reload()
    await expect(page.locator('.agenda')).toHaveAttribute('data-density', 'compact')
    await expect(page.locator('.cal-grid')).toContainText('P-0001')
    await button(page, 'Agrandir l’agenda').click()
    await expect(page.locator('.tool-bar')).not.toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('.tool-bar')).toBeVisible()
    await button(page, 'Liste').click()
    await expect(page.locator('.week-list')).not.toContainText('Jade Martin')
    // Even the first layout after a rotation must release the desktop sidebar.
    for (const width of [320, 1366, 390, 1180, 320]) {
      await page.setViewportSize({ width, height: 760 })
      await noOverflow(page)
      if (width <= 390) await expect(page.locator('.main-area')).toHaveCSS('margin-left', '0px')
      await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))
    }
  } finally {
    await removeTestAccount(a)
  }
})
