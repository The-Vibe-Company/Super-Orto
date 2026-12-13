import { test, expect } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { button, noOverflow } from './fixture'

for (const width of [1440, 390])
  test('Les repères du schéma public restent dans la page à ' + width + ' px', async ({ page }) => {
    const requests: string[] = []
    const errors: string[] = []
    page.on('request', (req) => {
      if (new URL(req.url()).pathname.startsWith('/api/')) requests.push(req.method())
    })
    page.on('pageerror', (err) => errors.push(err.message))
    await page.setViewportSize({ width, height: width > 600 ? 960 : 844 })
    await page.goto('/#schema-3d')
    await expect(button(page, 'Schéma 3D')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.oto-scene canvas')).toBeVisible({ timeout: 15000 })
    await expect(button(page, 'Dent 11 · Attache')).toBeVisible()
    await expect(button(page, 'Annuler le dernier repère')).toBeDisabled()
    await button(page, 'Taquet').click()
    await button(page, 'Dent 11 · Attache').click()
    await expect(button(page, 'Dent 11 · Taquet')).toBeVisible()
    await button(page, 'Gomme').click()
    await button(page, 'Dent 11 · Taquet').click()
    await expect(button(page, 'Dent 11')).toBeVisible()
    await button(page, 'Annuler le dernier repère').click()
    await expect(button(page, 'Dent 11 · Taquet')).toBeVisible()
    const scan = await new AxeBuilder({ page })
      .include('#imagerie')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect
      .soft(scan.violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]))
      .toEqual([])
    await button(page, 'Photos comparées').click()
    await expect(page.locator('#imagerie .comparison')).toBeVisible()
    await button(page, 'Schéma 3D').click()
    await expect(button(page, 'Dent 11 · Taquet')).toBeVisible()
    await button(page, 'Bas · Isoler l’arcade inférieure').click()
    await button(page, 'Dent 11 · Taquet').click()
    await expect(button(page, 'Haut · Isoler l’arcade supérieure')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await button(page, 'Rétablir le schéma de départ').click()
    await expect(button(page, 'Dent 11 · Attache')).toBeVisible()
    await expect(button(page, 'Annuler le dernier repère')).toBeDisabled()
    await noOverflow(page)
    expect(requests).toEqual([])
    await page.getByRole('link', { name: 'Essayer dans un dossier fictif' }).click()
    await expect(page).toHaveURL(/demo\?module=schema$/)
    await expect(page.getByRole('combobox')).toHaveValue('schema')
    await expect(button(page, 'Ouvrir la démo')).toBeEnabled()
    expect(errors).toEqual([])
  })
test('Si la 3D se coupe, les repères passent sur le plan, y compris au clavier', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 })
  await page.goto('/#imagerie')
  await button(page, 'Schéma 3D').click()
  const canvas = page.locator('.oto-scene canvas')
  await expect(canvas).toBeVisible({ timeout: 15000 })
  await button(page, 'Bague').click()
  await button(page, 'Dent 38').press('Enter')
  await canvas.evaluate((el: HTMLCanvasElement) =>
    el.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext(),
  )
  await expect(page.locator('.oto-off')).toContainText('continuer sur le plan')
  await expect(page.locator('#imagerie .tooth')).toHaveCount(32)
  await button(page, 'Dent 38 · Bague').press('Space')
  await expect(button(page, 'Dent 38')).toBeVisible()
  await noOverflow(page)
})
