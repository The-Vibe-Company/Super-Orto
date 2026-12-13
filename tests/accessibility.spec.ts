import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import type { PatientSummary } from '../shared/models'

async function inspect(page: Page, screen: string) {
  await page.evaluate(() => document.fonts.ready)
  await expect(page.locator('.working:visible')).toHaveCount(0)
  await noOverflow(page)
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  const issues = audit.violations.map((v) => ({
    rule: v.id,
    help: v.help,
    nodes: v.nodes.slice(0, 4).map((n) => ({ element: n.target, detail: n.failureSummary })),
  }))
  expect.soft(issues, screen).toEqual([])
}
for (const width of [1440, 390]) {
  const size = { width, height: width > 600 ? 960 : 844 }
  test('Accessibilité des pages publiques à ' + width + ' px', async ({ page }) => {
    test.setTimeout(75000)
    await page.setViewportSize(size)
    for (const route of [
      '/',
      '/connexion',
      '/inscription',
      '/demo',
      '/demo?visite=soins',
      '/fonctionnalites',
      '/cabinet-3d',
      '/cabinet-3d?piece=soins&heure=soir',
      '/miniature',
      '/miniature?heure=soir',
    ]) {
      await page.goto(route)
      await expect(page.locator('h1').first()).toBeVisible()
      await inspect(page, route)
    }
  })
  test('Accessibilité des écrans du cabinet à ' + width + ' px', async ({ page, baseURL }) => {
    test.setTimeout(180000)
    const account = await connect(page, baseURL!, true)
    try {
      const list: PatientSummary[] = await (await account.api.get(account.root + '/patients')).json()
      const patient = 'patients/' + list.find((p) => p.firstName === 'Louise')!.id
      await page.setViewportSize(size)
      for (const path of [
        'aujourdhui',
        'plan',
        'plan?piece=soins&heure=soir',
        'aide',
        'patients',
        'agenda',
        'disponibilites',
        'passages',
        'passages?exemple=1',
        'accueil',
        'departs',
        patient,
        patient + '?onglet=parcours',
        patient + '?onglet=schema',
        patient + '?onglet=schema&vue=3d',
        patient + '?onglet=documents',
        patient + '?onglet=notes',
        patient + '?onglet=historique',
        'taches',
        'taches?vue=reminders',
        'familles',
        'familles?vue=homes',
        'familles/premiere-visite',
        'correspondants',
        'correspondants/courriers',
        'finances',
        'finances?vue=bills',
        'finances?vue=accounts',
        'finances?vue=treasury',
        'accords',
        'laboratoire',
        'stock',
        'activite',
        'parametres',
        'parametres?onglet=cabinet',
        'parametres?onglet=motifs',
        'briefing',
        'liaison',
        'reprise',
        'horaires',
        'horaires?vue=equipe',
      ]) {
        await page.goto('/app/' + path)
        await expect(page.locator('main h1').first()).toBeVisible()
        await inspect(page, path.replace(patient, 'dossier'))
        if (path.endsWith('onglet=historique')) {
          await button(page, 'Synthèse PDF').click()
          await inspect(page, 'Synthèse du dossier')
        }
        if (path.endsWith('onglet=motifs')) {
          await button(page, 'Nouveau motif').click()
          await inspect(page, 'Création d’un motif de rendez-vous')
        }
        if (path.endsWith('onglet=schema&vue=3d')) {
          await button(page, 'Versions').click()
          await inspect(page, 'Relecture des repères 3D')
        }
      }
    } finally {
      await removeTestAccount(account)
    }
  })
}
test('Clavier, volets, raccourcis et formulaires du quotidien', async ({ page, baseURL }) => {
  test.setTimeout(75000)
  const account = await connect(page, baseURL!)
  try {
    await page.setViewportSize({ width: 1440, height: 940 })
    await page.goto('/app/aujourdhui')
    await expect(button(page, 'Nouveau patient').first()).toBeVisible()
    await inspect(page, 'Démarrage')
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Aller au contenu' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('main')).toBeFocused()
    await button(page, 'Nouveau patient').first().click()
    await expect(page.getByLabel('Prénom *')).toBeVisible()
    await inspect(page, 'Nouveau patient')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+k')
    await expect(page.getByRole('dialog', { name: 'Recherche rapide' })).toBeVisible()
    await inspect(page, 'Recherche rapide')
    await page.keyboard.press('Escape')
    await button(page, 'Réduire le menu').click()
    await expect(
      page.getByRole('navigation', { name: 'Cabinet' }).getByRole('link', { name: 'Patients' }),
    ).toBeVisible()
    await inspect(page, 'Navigation compacte')
    await page.setViewportSize({ width: 390, height: 844 })
    await button(page, 'Ouvrir le menu').click()
    await expect(button(page, 'Fermer le menu')).toBeFocused()
    await expect(page.locator('.main-area')).toHaveJSProperty('inert', true)
    await page.locator('.search-trigger').evaluate((el) => (el as HTMLButtonElement).focus())
    await expect(button(page, 'Fermer le menu')).toBeFocused()
    await inspect(page, 'Menu mobile')
    await page.keyboard.press('Escape')
    await expect(button(page, 'Ouvrir le menu')).toBeFocused()
    await page.goto('/app/agenda?vue=jour')
    await button(page, 'Nouveau rendez-vous').first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await inspect(page, 'Rendez-vous')
    await page.keyboard.press('Escape')
    await page.goto('/app/activite')
    const days = page.locator('.series-plot button')
    await days.first().focus()
    await page.keyboard.press('ArrowRight')
    await expect(days.nth(1)).toBeFocused()
    await page.keyboard.press('End')
    await expect(days.last()).toBeFocused()
    await expect(days.last()).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Home')
    await expect(days.first()).toBeFocused()
  } finally {
    await removeTestAccount(account)
  }
})
