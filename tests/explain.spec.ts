import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { button, noOverflow } from './fixture'

const board = (p: Page) => p.getByRole('img', { name: 'Calque de présentation temporaire' })
async function begin(p: Page) {
  await button(p, 'Expliquer sur la vue').click()
  await expect(board(p)).toBeFocused()
  await expect(p.locator('.explain-lines > *')).toHaveCount(0)
}

test('Expliquer sur les photos et sur la 3D, puis masquer sans garder de tracé', async ({ page }) => {
  test.setTimeout(50000)
  const calls: string[] = []
  const failures: string[] = []
  page.on('request', (req) => {
    if (new URL(req.url()).pathname.startsWith('/api/')) calls.push(req.method())
  })
  page.on('pageerror', (e) => failures.push(e.message))
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto('/consultation')
  await button(page, 'Images').click()
  await begin(page)
  const layer = board(page)
  await expect(page.getByRole('slider')).toBeDisabled()
  await layer.hover({ position: { x: 200, y: 140 } })
  await expect(layer.locator('.explain-spot')).toBeVisible()
  await button(page, 'Crayon').click()
  const b = (await layer.boundingBox())!
  await page.mouse.move(b.x + 60, b.y + 80)
  await page.mouse.down()
  await page.mouse.move(b.x + 167, b.y + 191, { steps: 10 })
  await page.mouse.up()
  const strokes = layer.locator('.explain-lines')
  await expect(strokes.locator('path')).toHaveAttribute('d', /Q/)
  await button(page, 'Couleur Bleu').click()
  await button(page, 'Cercle').click()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await expect(strokes.locator('circle')).toHaveAttribute('stroke', '#0f6cff')
  await page.keyboard.press('Control+z')
  await expect(strokes.locator('circle')).toHaveCount(0)
  await button(page, 'Rétablir le tracé').click()
  await expect(strokes.locator('circle')).toHaveCount(1)
  await button(page, 'Annuler le tracé').click()
  await expect(strokes.locator('path')).toHaveCount(1)
  await page.keyboard.press('Control+Shift+z')
  await expect(strokes.locator('circle')).toHaveCount(1)
  await button(page, 'Effacer les tracés temporaires').click()
  await expect(strokes.locator('>*')).toHaveCount(0)
  await expect(button(page, 'Rétablir le tracé')).toBeDisabled()
  await button(page, 'Fermer les outils temporaires').click()
  await expect(layer).toHaveCount(0)
  await expect(page.getByRole('slider')).toBeEnabled()
  await button(page, 'Côte à côte').click()
  await begin(page)
  await button(page, 'Cercle').click()
  await layer.click({ position: { x: 105, y: 95 } })
  await expect(strokes.locator('circle')).toHaveCount(1)
  await button(page, 'Vue suivante').click()
  await expect(layer).toHaveCount(0)
  await button(page, 'Rotation').click()
  await begin(page)
  await expect(page.locator('.model-spin')).toHaveAttribute('aria-pressed', 'false')
  await button(page, 'Crayon').click()
  await layer.press('Enter')
  await layer.press('ArrowDown')
  await layer.press('ArrowRight')
  await layer.press('Enter')
  await expect(strokes.locator('path')).toHaveCount(1)
  const checks = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(checks.violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary])).toEqual([])
  await page.keyboard.press('Escape')
  await expect(layer).toHaveCount(0)
  await expect(page.getByText('Présentation en pause')).toBeVisible()
  await button(page, 'Reprendre').click()
  await button(page, 'Rotation').waitFor()
  await begin(page)
  expect(calls).toEqual([])
  expect(failures).toEqual([])
})

test('Un cercle tactile ne fait pas défiler les vues, le changement de cadrage efface le calque', async ({
  browser,
  baseURL,
}) => {
  const ctx = await browser.newContext({
    baseURL,
    viewport: { width: 320, height: 644 },
    hasTouch: true,
    locale: 'fr-FR',
    reducedMotion: 'reduce',
  })
  const page = await ctx.newPage()
  try {
    await page.goto('/consultation')
    await button(page, 'Vue suivante').tap()
    await begin(page)
    await button(page, 'Cercle').tap()
    await board(page).tap({ position: { x: 144, y: 105 } })
    await expect(board(page).locator('.explain-lines circle')).toHaveCount(1)
    await expect(page.getByRole('slider')).toHaveValue('50')
    await noOverflow(page)
    await page.setViewportSize({ width: 844, height: 390 })
    await expect(board(page).locator('.explain-lines circle')).toHaveCount(0)
    await expect(button(page, 'Rétablir le tracé')).toBeDisabled()
    for (const viewport of [
      { width: 844, height: 390 },
      { width: 1280, height: 720 },
      { width: 1024, height: 768 },
      { width: 768, height: 1024 },
      { width: 734, height: 950 },
      { width: 390, height: 844 },
      { width: 320, height: 644 },
    ]) {
      await page.setViewportSize(viewport)
      await noOverflow(page)
      for (const q of ['.deck-top', '.deck-footer', '.explain-tools', '.deck-viewport']) {
        const box = await page
          .locator(q)
          .evaluate((el) => ({
            x: el.scrollWidth - el.clientWidth,
            y: el.scrollHeight - el.clientHeight,
          }))
        expect(box.x, q + ' ' + viewport.width).toBeLessThanOrEqual(1)
        if (q !== '.deck-viewport') expect(box.y, q + ' ' + viewport.width).toBeLessThanOrEqual(1)
      }
    }
    await button(page, 'Fermer les outils temporaires').tap()
    await expect(board(page)).toHaveCount(0)
  } finally {
    await ctx.close()
  }
})
