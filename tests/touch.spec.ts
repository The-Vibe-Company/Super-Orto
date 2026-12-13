import { test, expect } from '@playwright/test'
import { button, noOverflow } from './fixture'

test('Au toucher, de la dent aux pièces et aux deux arcades, dans les deux orientations', async ({
  browser,
  browserName,
  baseURL,
}) => {
  test.setTimeout(65000)
  const context = await browser.newContext({
    baseURL,
    locale: 'fr-FR',
    reducedMotion: 'reduce',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    ...(browserName === 'firefox' ? {} : { isMobile: true }),
  })
  const errors: string[] = []
  try {
    const page = await context.newPage()
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/')
    await expect(button(page, 'Animer la dent')).toBeVisible({ timeout: 15000 })
    await button(page, 'Nacre').tap()
    await expect(button(page, 'Nacre')).toHaveAttribute('aria-pressed', 'true')
    await button(page, 'Empreinte').tap()
    await expect(button(page, 'Empreinte')).toHaveAttribute('aria-pressed', 'true')
    await button(page, 'Déployer la sculpture en lamelles').tap()
    await expect(page.locator('.prism-shape canvas')).toHaveAttribute('data-opening', '100', {
      timeout: 14000,
    })
    const opening = page.getByLabel('Écartement des lamelles')
    const bounds = (await opening.boundingBox())!
    await page.touchscreen.tap(bounds.x + bounds.width * 0.5, bounds.y + bounds.height * 0.5)
    await expect.poll(async () => Number(await opening.inputValue())).toBeLessThan(62)
    expect(Number(await opening.inputValue())).toBeGreaterThan(38)
    await button(page, 'Réunir les lamelles').tap()
    await expect(page.locator('.prism-shape canvas')).toHaveAttribute('data-opening', '0')
    await noOverflow(page)
    await button(page, 'Ouvrir le menu').tap()
    await page.locator('.land-header').getByRole('link', { name: 'Cabinet 3D' }).tap()
    const model = page.locator('.pavilion')
    await expect(model).toHaveAttribute('data-state', 'live', { timeout: 15000 })
    await button(page, 'Soir').tap()
    await button(page, 'Explorer la pièce 03 Salle de soins').tap()
    await expect(model).toHaveAttribute('data-place', 'soins')
    await expect(model).toHaveAttribute('data-mode', 'soir')
    await expect(model.getByRole('link', { name: 'Relire la chronologie' })).toHaveAttribute(
      'href',
      '/demo?module=chronologie',
    )
    await page.setViewportSize({ width: 844, height: 390 })
    await button(page, 'Vue d’ensemble').tap()
    await expect(model).toHaveAttribute('data-place', 'plan')
    await noOverflow(page)
    await page.goto('/#imagerie')
    await button(page, 'Placer l’aligneur').tap()
    await expect(page.getByRole('slider', { name: 'Position de l’aligneur' })).toHaveValue('100')
    await page.setViewportSize({ width: 390, height: 844 })
    await button(page, 'Schéma 3D').tap()
    await button(page, 'Taquet').tap()
    await button(page, 'Dent 11 · Attache').tap()
    await expect(button(page, 'Dent 11 · Taquet')).toBeVisible()
    await button(page, 'Bas · Isoler l’arcade inférieure').tap()
    await button(page, 'Dent 11 · Taquet').tap()
    await expect(button(page, 'Haut · Isoler l’arcade supérieure')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await noOverflow(page)
    await page.getByRole('link', { name: 'Essayer dans un dossier fictif' }).tap()
    await expect(page).toHaveURL(baseURL + '/demo?module=schema')
    await expect(button(page, 'Ouvrir la démo')).toBeEnabled()
    await noOverflow(page)
    expect(errors).toEqual([])
  } finally {
    await context.close()
  }
})
