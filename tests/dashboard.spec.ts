import { test, expect } from '@playwright/test'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { now, capitalize } from '../shared/dates'
import type { Patient } from '../shared/models'
test('Tableau de bord, actions contextuelles, navigation et choix d’ambiance', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.setViewportSize({ width: 1440, height: 910 })
    await page.goto('/app')
    const spot = page.locator('.spotlight')
    await expect(spot).toContainText('Sacha Robin')
    await button(page, 'Fiche de séance').click()
    await expect(page.getByRole('dialog')).toContainText('Sacha Robin')
    await page.keyboard.press('Escape')
    await button(page, 'Séance suivante').click()
    await expect(spot).toContainText('Lou Colin')
    await button(page, 'Voir le rendez-vous').click()
    await expect(page.getByRole('dialog')).toContainText('Lou Colin')
    await page.keyboard.press('Escape')
    await button(page, 'Semaine suivante').click()
    const week = now().plus({ weeks: 1 })
    await expect(page.locator('.today-panel h2')).toContainText(capitalize(week.toFormat('cccc d LLLL')))
    await page.locator('.day-week button:not(.week-arrow)').first().click()
    const date = week.startOf('week').toISODate()!
    await expect(
      page.locator('.today-panel').getByRole('link', { name: 'Agenda', exact: true }),
    ).toHaveAttribute('href', '/app/agenda?vue=jour&date=' + date)
    await page.locator('.day-summary').getByRole('button', { name: 'Aujourd’hui' }).click()
    await expect(page.locator('.today-list>button')).toHaveCount(9)
    await button(page, 'Réduire le menu').click()
    for (const [name, id] of [
      ['Essentiel', 'compact'],
      ['Cristal', 'crystal'],
      ['Côte d’Azur', 'riviera'],
    ]) {
      await button(page, 'Personnaliser mon espace').click()
      await page.getByRole('button', { name: new RegExp(name) }).click()
      await page.reload()
      await expect(page.locator('.practice')).toHaveAttribute('data-scene', id)
      await expect(button(page, 'Développer le menu')).toBeVisible()
      for (const width of [1440, 1024, 851, 768, 600, 390, 320]) {
        await page.setViewportSize({ width, height: 830 })
        await noOverflow(page)
        if (id === 'compact') {
          const clear = await page.locator('.scene-compact.seaside').evaluate((header) => {
            const panel = header.querySelector('.scene-plan')!.getBoundingClientRect()
            return [...header.querySelectorAll('h1,p,.button-row button')].every((el) => {
              const box = el.getBoundingClientRect()
              return box.right <= panel.left || box.top >= panel.bottom || box.bottom <= panel.top
            })
          })
          expect(clear, 'Actions du bandeau accessibles à ' + width + ' px').toBe(true)
        }
      }
      await page.setViewportSize({ width: 1440, height: 910 })
    }
    await button(page, 'Développer le menu').click()
    await expect(page.getByRole('link', { name: 'Agenda', exact: true }).first()).toBeVisible()
  } finally {
    await removeTestAccount(account)
  }
})
test('Illustrations de dossiers facultatives sur téléphone', async ({ baseURL, page }) => {
  const a = await connect(page, baseURL!)
  try {
    await page.setViewportSize({ width: 320, height: 780 })
    await page.goto('/app')
    await button(page, 'Nouveau patient').click()
    await page.getByLabel('Prénom *').fill('Ninon')
    await page.getByLabel('Nom *', { exact: true }).fill('Exemple')
    await page.getByText('Choisir une illustration').click()
    await button(page, 'Illustration 4').click()
    await button(page, 'Créer le dossier').click()
    await expect(page.locator('.patient-header .portrait')).toBeVisible()
    await noOverflow(page)
    const patients: Patient[] = await (await a.api.get(a.root + '/patients')).json()
    expect(patients[0].portrait).toBe(4)
    await button(page, 'Modifier').first().click()
    await page.getByText('Changer l’illustration').click()
    await button(page, 'Initiales').click()
    await button(page, 'Enregistrer').click()
    await expect(page.locator('.patient-header .avatar')).toHaveText('NE')
  } finally {
    await removeTestAccount(a)
  }
})
test('Première ouverture, création et réorganisation des raccourcis du poste', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!)
  try {
    await page.setViewportSize({ width: 320, height: 780 })
    await page.goto('/app')
    await page.getByRole('button', { name: /Importer des dossiers fictifs/ }).click()
    await expect(page.getByRole('dialog')).toContainText('Télécharger le modèle')
    await page.keyboard.press('Escape')
    await button(page, 'Personnaliser mon espace').click()
    await page.getByRole('button', { name: /Mes raccourcis/ }).click()
    const list = page.locator('.pins-options')
    for (const name of [
      'Caisse',
      'Liste d’attente',
      'Questionnaires',
      'Premières visites',
      'Patients du jour',
    ]) {
      await list.getByRole('button', { name, exact: true }).click()
      await noOverflow(page)
    }
    await expect(list.getByRole('button').first()).toBeDisabled()
    await button(page, 'Retirer Premières visites').click()
    await button(page, 'Avancer Liste d’attente').click()
    await button(page, 'Terminer').click()
    await page.reload()
    const pins = page.getByRole('navigation', { name: 'Mes raccourcis' }).getByRole('link')
    await expect(pins).toHaveText(['Liste d’attente', 'Caisse', 'Questionnaires', 'Patients du jour'])
    await noOverflow(page)
    await button(page, 'Charger les exemples').click()
    await button(page, 'Charger 16 patients').click()
    await expect(page.locator('.first-day')).toHaveCount(0)
    await expect(page.locator('.spotlight')).toBeVisible()
    await pins.last().click()
    await expect(page).toHaveURL(/patients\?groupe=jour/)
    await expect(page.getByText('Sacha Robin').first()).toBeVisible()
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
