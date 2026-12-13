import { expect, test } from '@playwright/test'
import { button, connect, noOverflow, removeTestAccount } from './fixture'

test('Une rubrique indisponible laisse le menu accessible et permet de recharger', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    await page.goto('/app/aujourdhui')
    await expect(page.locator('main h1')).toBeVisible()
    const menu = page.getByRole('navigation', { name: 'Cabinet' })
    for (const [width, height] of [
      [1280, 720],
      [1366, 768],
      [1024, 800],
      [1440, 900],
      [1440, 960],
    ]) {
      await page.setViewportSize({ width, height })
      await page.evaluate(() => document.fonts.ready)
      expect(await menu.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
      await noOverflow(page)
    }
    const agendaModule = (url: URL) =>
      /\/(?:assets\/Agenda-[\w-]+\.js|src\/app\/Agenda\.tsx)$/.test(url.pathname)
    await page.route(agendaModule, (route) => route.abort())
    await menu.getByRole('link', { name: 'Agenda', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('Impossible d’ouvrir cette page')
    await expect(menu.getByRole('link', { name: 'Paramètres' })).toBeVisible()
    await page.unroute(agendaModule)
    await button(page, 'Actualiser la page').click()
    await expect(page.locator('main h1')).toHaveText('Agenda')
    await page.goto('/app/laboratoire')
    await expect(page.locator('.lab-studio .ops-snapshot')).toHaveCSS('display', 'grid')
    await expect(page.locator('.lab-studio .mini-room')).toHaveCSS('background-image', /espaces\.webp/)
    await expect(page.locator('.lab-grid .case-head').first()).toHaveCSS('display', 'flex')
  } finally {
    await removeTestAccount(account)
  }
})
