import { test, expect } from '@playwright/test'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { today } from '../shared/dates'
for (const width of [1440, 390])
  test(
    'Création au téléphone, arrivée, séance et contrôle à ' + width + ' px',
    async ({ page, baseURL }) => {
      const account = await connect(page, baseURL!)
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      try {
        await page.setViewportSize({ width, height: 890 })
        await page.goto('/app')
        await button(page, 'Nouveau rendez-vous').click()
        await button(page, 'Créer un patient').click()
        await page.getByLabel('Prénom *').fill('Nina')
        await page.getByLabel('Nom *', { exact: true }).fill('Essai')
        await button(page, 'Créer le dossier').click()
        await expect(page.locator('.picked')).toContainText('Nina Essai')
        await page.locator('#visit-form input[type=date]').fill(today())
        await page.locator('#visit-form input[type=time]').fill('11:00')
        await button(page, 'Planifier').click()
        await expect(page.locator('.today-list')).toContainText('Nina Essai')
        await noOverflow(page)
        await page.goto('/app/accueil')
        for (const action of ['Arrivé', 'Installer', 'Terminer']) await button(page, action).click()
        await expect(page.getByRole('dialog')).toContainText('Prochain contrôle')
        await button(page, '8 sem.').click()
        await button(page, 'Choisir un créneau').click()
        await button(page, 'Planifier').click()
        await expect(page.getByRole('dialog')).toHaveCount(0)
        await noOverflow(page)
        await page.goto('/app/agenda?vue=jour')
        await page.locator('.cal-event').filter({ hasText: 'Nina Essai' }).click()
        await page.getByRole('link', { name: /Nina Essai/ }).click()
        await button(page, 'Rendez-vous').click()
        await expect(page.locator('.appointment-list>button')).toHaveCount(2)
        await button(page, 'Tâches').click()
        await button(page, 'Nouvelle tâche').click()
        await page.getByLabel('Intitulé').fill('Vérifier le compte rendu')
        await button(page, 'Enregistrer').click()
        await page.getByRole('checkbox', { name: 'Vérifier le compte rendu' }).click()
        await expect(page.locator('.task-line.complete')).toHaveCount(1)
        await noOverflow(page)
        expect(errors).toEqual([])
      } finally {
        await removeTestAccount(account)
      }
    },
  )
test('Découverte et navigation des exemples', async ({ page, baseURL }) => {
  const account = await connect(page, baseURL!)
  try {
    await page.goto('/app')
    await button(page, 'Charger les exemples').click()
    await button(page, 'Charger 16 patients').click()
    await expect(page.locator('.today-list>button')).toHaveCount(9)
    await button(page, 'Toute la journée').click()
    await expect(page.locator('.today-list>button')).toHaveCount(10)
    await page.getByRole('navigation').getByRole('link', { name: 'Agenda' }).click()
    await expect(page.locator('.cal-grid')).toBeVisible()
    await button(page, 'Liste').click()
    await expect(page.locator('.week-list')).toContainText('Jade Martin')
    await noOverflow(page)
    await page.goto('/app/parametres?onglet=cabinet')
    await button(page, 'Retirer les exemples').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Retirer les exemples' }).click()
    await expect(button(page, 'Charger les exemples')).toBeVisible()
  } finally {
    await removeTestAccount(account)
  }
})
