import { test, expect } from '@playwright/test'
import { button, noOverflow } from './fixture'
import { AxeBuilder } from '@axe-core/playwright'

test('Sur le site, comparer le même passage sans changer de scène ni ouvrir de compte', async ({
  page,
}) => {
  const calls: string[] = []
  const meshes: string[] = []
  page.on('request', (r) => {
    const url = new URL(r.url())
    if (url.pathname.startsWith('/api/')) calls.push(url.pathname)
    if (/\/seat(?:-[a-zA-Z0-9_-]+)?\.pack$/.test(url.pathname) && !url.searchParams.has('import'))
      meshes.push(url.pathname)
  })
  await page.setViewportSize({ width: 1440, height: 940 })
  await page.goto('/#cabinet')
  await expect(page.locator('#apercu')).toBeVisible()
  expect(meshes).toEqual([])
  const tab = button(page, 'Fauteuils 3D')
  await tab.click()
  const sample = page.locator('.duo-demo')
  const canvas = sample.locator('canvas[data-pose=still]')
  const where = sample.locator('.round-where')
  const clock = sample.locator('.round-clock time')
  const two = sample.getByRole('button', { name: '2 fauteuils Fin à 12:00' })
  const one = sample.getByRole('button', { name: '1 fauteuil Fin à 13:25' })
  await expect(canvas).toBeVisible()
  await expect(two).toHaveAttribute('aria-pressed', 'true')
  await expect(where).toContainText('Fauteuil 1 · Jade')
  await expect(clock).toHaveText('09:00')
  await expect(sample.locator('.station:visible')).toHaveCount(2)
  await canvas.evaluate((c) => c.setAttribute('data-kept', 'yes'))
  await sample.getByRole('button', { name: /Zoé/ }).click()
  await expect(clock).toHaveText('09:10')
  await sample.getByRole('slider').press('ArrowRight')
  await one.click()
  await expect(where).toContainText('Fauteuil 1 · Zoé')
  await expect(clock).toHaveText('09:51')
  await expect(sample.locator('.station:visible')).toHaveCount(1)
  await expect(sample.locator('.round-strip')).toHaveCount(1)
  await expect(sample.locator('.round-totals')).toContainText('2 h 55')
  await two.click()
  await expect(clock).toHaveText('09:11')
  await expect(where).toContainText('Fauteuil 2 · Zoé')
  await expect(sample.locator('.station:visible')).toHaveCount(2)
  await expect(sample.locator('.round-strip')).toHaveCount(2)
  await expect(canvas).toHaveAttribute('data-kept', 'yes')
  await expect(page.getByRole('link', { name: 'Explorer cet écran' })).toHaveAttribute(
    'href',
    '/fonctionnalites/passages',
  )
  await expect(page.getByRole('link', { name: 'Essayer avec des patients fictifs' })).toHaveAttribute(
    'href',
    '/demo?module=passages',
  )
  expect(meshes).toHaveLength(1)
  expect(calls).toEqual([])
  await noOverflow(page)
  await button(page, 'Planning').click()
  await expect(sample).toHaveCount(0)
  await expect(page.locator('#apercu')).toBeVisible()
})
test('Lien direct, clavier, graphismes limités et choix au téléphone', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'WebGL2RenderingContext', { value: undefined }),
  )
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#fauteuils')
  const sample = page.locator('.duo-demo')
  const tab = button(page, 'Fauteuils 3D')
  await expect(tab).toHaveAttribute('aria-pressed', 'true')
  await expect(tab).toBeInViewport()
  await expect(sample.locator('.station-line')).toHaveAttribute('data-render', 'still')
  const next = button(page, 'Passage suivant')
  await expect(next).toBeInViewport()
  await next.press('Enter')
  await expect(sample.locator('.round-where')).toContainText('Zoé')
  for (const w of [390, 320, 530, 721, 845, 931, 1024, 1130, 1440]) {
    await page.setViewportSize({ width: w, height: 844 })
    for (const count of [1, 2]) {
      await sample
        .locator('.duo-choice button')
        .nth(count - 1)
        .click()
      await expect(sample.locator('.station:visible')).toHaveCount(count)
      await expect(sample.locator('.round-clock time')).toHaveText(count === 1 ? '09:50' : '09:10')
      await noOverflow(page)
      if ((w === 390 && count === 1) || (w === 1440 && count === 2)) {
        const a = await new AxeBuilder({ page })
          .include('.preview-stage')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze()
        expect(a.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
      }
    }
  }
  await page.getByRole('link', { name: 'Explorer cet écran' }).click()
  await expect(page).toHaveURL(/fonctionnalites\/passages/)
  await expect(page.locator('.guide-intro h1')).toContainText('Un praticien')
})
