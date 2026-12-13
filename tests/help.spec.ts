import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { button, connect, noOverflow, removeTestAccount, register } from './fixture'
import type { PatientSummary } from '../shared/models'

const search = (p: Page) => p.getByRole('searchbox', { name: 'Chercher dans les guides' })
const heading = (p: Page) => p.locator('.manual-article h2:visible')
const sheet = (p: Page) => p.getByRole('dialog', { name: 'Aide du cabinet' })

test('L’aide suit le dossier, ouvre sa 3D et partage uniquement un sujet générique', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.setViewportSize({ width: 1440, height: 940 })
    const list: PatientSummary[] = await (await account.api.get(account.root + '/patients')).json()
    const louise = list.find((p) => p.firstName === 'Louise')!
    const url = '/app/patients/' + louise.id + '?onglet=documents'
    await page.goto(url)
    await expect(button(page, 'Démo 3D')).toBeVisible()
    await page.keyboard.press('F1')
    await expect(sheet(page)).toBeVisible()
    await expect(heading(page)).toHaveText('Comparer deux photos')
    await search(page).fill('3d')
    await search(page).press('Enter')
    await expect(heading(page)).toHaveText('Manipuler une empreinte en 3D')
    await button(page, 'Copier le lien').click()
    await expect(button(page, 'Lien copié')).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      baseURL + '/app/aide?sujet=modele',
    )
    await expect(page.getByRole('link', { name: /Ouvrir cette fiche/ })).toHaveAttribute(
      'href',
      '/app/aide?sujet=modele',
    )
    const audit = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(audit.violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary])).toEqual([])
    await page.screenshot({ path: test.info().outputPath('guide-patient.png') })
    await button(page, 'Ouvrir la démo 3D').click()
    await expect(page.getByRole('dialog', { name: 'Exploration 3D' })).toBeVisible()
    await expect(page).toHaveURL(baseURL + url + '&vue=3d')
    await page.keyboard.press('F1')
    await expect(sheet(page)).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(page.locator('dialog[open]')).toHaveCount(0)
    await expect(page).toHaveURL(baseURL + url)
    await page.keyboard.press('?')
    await expect(sheet(page)).toBeVisible()
    await search(page).fill('je veux présenter le suivi')
    await search(page).press('Enter')
    await button(page, 'Préparer une présentation').click()
    await expect(page.getByRole('dialog', { name: 'Présenter le suivi' })).toBeVisible()
    await expect(page).toHaveURL(baseURL + '/app/patients/' + louise.id + '?vue=presentation')
    await page.keyboard.press('Escape')
    await expect(page.locator('dialog[open]')).toHaveCount(0)
    await button(page, 'Aide').click()
    await expect(heading(page)).toHaveText('Retrouver les rubriques du dossier')
    await page.getByRole('link', { name: 'Centre d’aide' }).click()
    await expect(page).toHaveURL(baseURL + '/app/aide?sujet=dossier')
    await expect(sheet(page)).toHaveCount(0)
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})

test('Après connexion, le guide partagé est lisible sur téléphone et demande un dossier explicite', async ({
  page,
  baseURL,
}) => {
  const account = await register(baseURL!)
  try {
    await account.api.post(account.root + '/examples', { data: {} })
    const suffix = '?sujet=presentation'
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/app/aide' + suffix + '&autre=ignorer')
    await expect(page).toHaveURL(baseURL + '/connexion' + suffix)
    await page.getByLabel('Adresse e-mail').fill(account.user.email)
    await page.locator('#password').fill(account.user.password)
    await button(page, 'Se connecter').click()
    await expect(page).toHaveURL(baseURL + '/app/aide' + suffix)
    await expect(heading(page)).toHaveText('Présenter un suivi au fauteuil')
    await noOverflow(page)
    await page.screenshot({ path: test.info().outputPath('guide-mobile.png'), fullPage: true })
    await button(page, 'Préparer une présentation').click()
    await expect(page.getByRole('dialog', { name: 'Choisir le dossier' })).toBeVisible()
    await page.getByLabel('Choisir un patient').fill('louise')
    await page.getByRole('button', { name: /Louise Moreau/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Préparer une présentation' }).click()
    await expect(page.getByRole('dialog', { name: 'Présenter le suivi' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('dialog[open]')).toHaveCount(0)
    await page.setViewportSize({ width: 320, height: 700 })
    await button(page, 'Ouvrir le menu').click()
    await page.getByRole('button', { name: /Aide · Version d’essai/ }).click()
    await expect(sheet(page)).toBeVisible()
    await search(page).fill('requête sans aucune réponse')
    await expect(page.getByText('Aucune fiche trouvée')).toBeVisible()
    await button(page, 'Supprimer les filtres').click()
    await page.getByLabel('Filtrer par rubrique').selectOption({ label: 'Finances' })
    await search(page).fill('secu')
    await button(page, 'Suivre une demande d’accord préalable').click()
    await expect(heading(page)).toHaveText('Suivre une demande d’accord préalable')
    await expect(sheet(page)).toContainText('télétransmission')
    await noOverflow(page)
    await button(page, 'Suivre les demandes').click()
    await expect(page.getByRole('heading', { name: 'Prise en charge' })).toBeVisible()
    await expect(button(page, 'Ouvrir le menu')).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Control+k')
    const bar = page.getByRole('textbox', { name: 'Recherche rapide' })
    await bar.fill('aide')
    await bar.press('Enter')
    await expect(heading(page)).toHaveText('Préparer sa journée')
    await button(page, 'Commencer la visite').click()
    await expect(page.locator('.trial-guide')).toContainText('Le planning')
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
