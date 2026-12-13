import { expect, test } from '@playwright/test'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
test('Le plan suit les passages, protège les noms et ouvre la consultation du dossier choisi', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.setViewportSize({ width: 1440, height: 960 })
    await page.goto('/app')
    await page.getByRole('link', { name: 'Cabinet en 3D' }).click()
    const plan = page.locator('.pv-work')
    const chairs = page.locator('.plan-chair')
    await expect(plan).toHaveAttribute('data-state', 'live', { timeout: 15000 })
    await expect(plan).toContainText('10 rendez-vous')
    await expect(plan).toContainText('2 en attente')
    await expect(plan).toContainText('1 en séance')
    await expect(plan.locator('.pv-shortcuts button')).toHaveCount(0)
    await expect(chairs).toHaveCount(2)
    await expect(page.locator('.practice-plan')).not.toContainText(
      /Lou Colin|Sacha Robin|Alice Petit|Louise Moreau/,
    )
    await expect(chairs.first().locator('.plan-passages')).toContainText(/En attente · \d+ min/)
    await chairs.first().getByRole('button', { name: 'Voir 1 autre passage' }).click()
    await expect(chairs.first().locator('.plan-passages button')).toHaveCount(4)
    await button(page, 'Réduire la liste').click()
    await button(page, 'Afficher les noms').click()
    await expect(chairs.first()).toContainText('Lou Colin')
    await expect(chairs.last()).toContainText('Sacha Robin')
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
      Reflect.deleteProperty(document, 'hidden')
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await expect(button(page, 'Afficher les noms')).toBeVisible()
    await chairs
      .first()
      .getByRole('button', { name: /Ticket A01/ })
      .click()
    await expect(page.getByRole('dialog', { name: 'Rendez-vous' })).toContainText('Lou Colin')
    await button(page, 'Installer au fauteuil').click()
    await expect(plan).toContainText('1 en attente')
    await expect(plan).toContainText('2 en séance')
    await expect(chairs.first().locator('.plan-focus')).toContainText('Passage de 10:30')
    await button(page, 'Explorer la pièce 03 Salle de soins').click()
    await expect(plan.getByRole('link', { name: 'Palettes de séance' })).toHaveAttribute(
      'href',
      '/app/familles?vue=couleurs',
    )
    await button(page, 'Soir').click()
    await expect(plan).toHaveAttribute('data-mode', 'soir')
    await button(page, 'Préparer une consultation').click()
    await expect(button(page, 'Ouvrir le dossier')).toBeDisabled()
    await page.getByLabel('Choisir un patient').fill('Louise')
    await page.getByRole('button', { name: /Louise Moreau/ }).click()
    await button(page, 'Ouvrir le dossier').click()
    await expect(page.locator('.consult-setup')).toBeVisible()
    await expect(page).toHaveURL(/patients\/[^?]+\?vue=presentation/)
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
test('Le plan mobile ouvre les bons outils, avec le fauteuil choisi et son aide contextuelle', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.setViewportSize({ width: 320, height: 780 })
    await page.goto('/app/plan?piece=reception')
    const plan = page.locator('.pv-work')
    await expect(plan).toHaveAttribute('data-place', 'reception')
    await expect(plan.getByRole('link', { name: 'Passages du jour' })).toHaveAttribute(
      'href',
      /\/app\/passages\?date=\d{4}-\d{2}-\d{2}/,
    )
    await expect(plan).toContainText('10 rendez-vous')
    await noOverflow(page)
    await button(page, 'Planifier un rendez-vous').click()
    await expect(page.getByRole('dialog', { name: 'Nouveau rendez-vous' })).toBeVisible()
    await page.keyboard.press('Escape')
    await button(page, 'Créer un patient').click()
    await expect(page.getByRole('dialog', { name: 'Nouveau patient' })).toBeVisible()
    await page.keyboard.press('Escape')
    await button(page, 'Vue d’ensemble').click()
    await button(page, 'Explorer la pièce 02 Salle d’attente').click()
    await expect(plan.getByRole('link', { name: 'Préparer un départ' })).toHaveAttribute(
      'href',
      '/app/departs',
    )
    await button(page, 'Vue d’ensemble').click()
    await button(page, 'Explorer la pièce 04 Laboratoire').click()
    await expect(plan.getByRole('link', { name: 'Reprendre des modèles' })).toHaveAttribute(
      'href',
      '/app/reprise?vue=files',
    )
    await expect(plan.getByRole('link', { name: 'Stock à vérifier' })).toHaveAttribute(
      'href',
      '/app/stock?vue=low',
    )
    await expect(plan.getByRole('link', { name: 'Commandes à vérifier' })).toHaveAttribute(
      'href',
      '/app/laboratoire?vue=check',
    )
    await noOverflow(page)
    await button(page, 'Planifier un rendez-vous au fauteuil 2').click()
    await expect(
      page.getByRole('dialog').getByRole('combobox', { name: 'Fauteuil', exact: true }),
    ).toHaveValue('2')
    await page.keyboard.press('Escape')
    await page
      .locator('.plan-chair')
      .last()
      .getByRole('link', { name: /en attente/ })
      .click()
    await expect(page.locator('.chair-filter[aria-pressed=true]')).toContainText('Fauteuil 2')
    await expect(page.locator('.queue-card.stage-waiting')).toHaveCount(1)
    await page.keyboard.press('Control+k')
    const find = page.getByRole('textbox', { name: 'Recherche rapide' })
    await find.fill('Cabinet en 3D')
    await find.press('Enter')
    await expect(plan).toHaveAttribute('data-place', 'plan')
    await page.keyboard.press('F1')
    await expect(page.locator('.manual-article h2:visible')).toHaveText(
      'Explorer la maquette du cabinet',
    )
    await page.keyboard.press('Escape')
    for (const width of [320, 390, 851, 1024, 1440]) {
      await page.setViewportSize({ width, height: 880 })
      await noOverflow(page)
    }
  } finally {
    await removeTestAccount(account)
  }
})
