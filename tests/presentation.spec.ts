import { test, expect } from '@playwright/test'
import { button, connect, removeTestAccount, noOverflow } from './fixture'
import { AxeBuilder } from '@axe-core/playwright'

test('Une consultation d’exemple sans compte, sans appel au cabinet et avec retour à la visite', async ({
  page,
}) => {
  test.setTimeout(50000)
  const calls: string[] = []
  const errors: string[] = []
  page.on('request', (req) => {
    if (new URL(req.url()).pathname.startsWith('/api/')) calls.push(req.method())
  })
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/consultation')
  await expect(page.getByRole('dialog', { name: 'En consultation' })).toContainText(
    'Consultation fictive',
  )
  for (const [width, height] of [
    [1440, 960],
    [1280, 720],
    [1024, 768],
    [768, 1024],
    [390, 844],
    [320, 644],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => document.fonts.ready)
    await expect(page.locator('.screen-progress')).toBeVisible()
    await noOverflow(page)
    for (const selector of ['.consultation-deck', '.deck-viewport', '.deck-footer']) {
      expect(
        await page.locator(selector).evaluate((el) => el.scrollWidth - el.clientWidth),
        selector + ' ' + width,
      ).toBeLessThanOrEqual(1)
    }
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await button(page, 'Vue suivante').click()
  await expect(page.getByRole('slider')).toHaveValue('50')
  await button(page, 'Côte à côte').click()
  await expect(page.locator('figure img')).toHaveCount(2)
  await page
    .locator('figure img')
    .evaluateAll(async (images) => Promise.all(images.map((i) => (i as HTMLImageElement).decode())))
  await button(page, 'Modèle 3D').click()
  await expect(button(page, 'Rotation')).toBeVisible()
  await button(page, 'La suite').click()
  await expect(page.locator('.screen-entries article')).toHaveCount(2)
  const checks = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(checks.violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])])).toEqual(
    [],
  )
  await button(page, 'Terminer').click()
  await expect(page.getByRole('link', { name: 'Préparer ma consultation' })).toHaveAttribute(
    'href',
    '/demo?module=consultation',
  )
  await button(page, 'Découvrir le logiciel').click()
  await expect(page.getByRole('heading', { name: 'Le suivi en grand.' })).toBeVisible()
  await page.getByRole('link', { name: 'Voir l’exemple en grand' }).click()
  await expect(page.locator('.screen-progress')).toBeVisible()
  await button(page, 'Quitter la présentation').click()
  await expect(page).toHaveURL(/fonctionnalites\/consultation/)
  await expect(page.locator('#root')).not.toHaveAttribute('inert', '')
  expect(calls).toEqual([])
  expect(errors).toEqual([])
})
test('Si un compte est connecté, la consultation de la vitrine ne modifie aucun dossier', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!)
  try {
    await page.goto('/')
    await page.getByRole('link', { name: 'Voir une consultation' }).click()
    await expect(page.locator('.screen-progress')).toBeVisible()
    await button(page, 'Masquer la présentation').click()
    await page.getByRole('link', { name: 'Préparer ma consultation' }).click()
    await expect(
      page.getByRole('heading', { name: 'Vous êtes déjà connecté.', exact: true }),
    ).toBeVisible()
    await expect(button(page, 'Retrouver mon cabinet')).toBeVisible()
    expect(await (await page.request.get(account.root + '/patients')).json()).toEqual([])
  } finally {
    await removeTestAccount(account)
  }
})
