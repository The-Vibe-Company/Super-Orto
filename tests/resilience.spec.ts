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

test('Une coupure pendant une note préserve la saisie sans rejouer les écritures', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!)
  try {
    const { api, root } = account
    const created = await api.post(root + '/patients', {
      data: { firstName: 'Églantine', lastName: 'Exemple' },
    })
    const { id } = await created.json()
    const detail = root + '/patients/' + id
    let broken = false,
      writes = 0
    await page.route(
      (url) => [root, root + '/patients', detail, detail + '/notes'].includes(url.pathname),
      (route) => {
        if (route.request().method() === 'POST') {
          writes++
          return route.continue()
        }
        if (!broken) return route.continue()
        if (new URL(route.request().url()).pathname === detail)
          return route.fulfill({ status: 200, contentType: 'text/html', body: 'Interruption' })
        return route.fulfill({ status: 503, json: { error: 'Interruption temporaire' } })
      },
    )
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/app/patients/' + id)
    await expect(page.locator('.sync-state.ready')).toBeAttached({ timeout: 10000 })
    await button(page, 'Nouvelle note').first().click()
    const dialog = page.getByRole('dialog', { name: 'Nouvelle note' })
    const field = dialog.locator('textarea[name="body"]')
    const text = 'Saisie fictive conservée pendant une interruption.'
    await field.fill(text)
    broken = true
    expect(
      (await api.post(root + '/patients', { data: { firstName: 'Ambre', lastName: 'Test' } })).status(),
    ).toBe(201)
    await expect(dialog.getByText('Synchronisation interrompue')).toBeVisible({ timeout: 9000 })
    await expect(field).toHaveValue(text)
    await noOverflow(page)
    broken = false
    await dialog.getByRole('button', { name: 'Réessayer' }).click()
    await expect(dialog.getByRole('status')).toHaveCount(0)
    await expect(field).toHaveValue(text)
    await page.context().setOffline(true)
    await expect(dialog.getByText('Hors connexion')).toBeVisible()
    await page.context().setOffline(false)
    await expect(dialog.getByText('Hors connexion')).toHaveCount(0)
    await expect(field).toHaveValue(text)
    expect(writes).toBe(0)
    await dialog.getByRole('button', { name: 'Ajouter la note' }).click()
    await expect(page.getByText(text, { exact: true })).toBeVisible()
    expect(writes).toBe(1)
    await page.reload()
    await expect(page.getByText(text, { exact: true })).toHaveCount(1)
  } finally {
    await page.context().setOffline(false)
    await removeTestAccount(account)
  }
})

test('Un accès retiré ne réutilise jamais le dossier chargé', async ({ baseURL, page }) => {
  const account = await connect(page, baseURL!)
  try {
    const { api, root } = account
    const created = await api.post(root + '/patients', {
      data: { firstName: 'Alice', lastName: 'Exemple' },
    })
    const { id } = await created.json()
    await page.goto('/app/patients/' + id)
    await expect(page.getByRole('heading', { name: 'Alice Exemple' })).toBeVisible()
    await page.route('**' + root, (route) =>
      route.fulfill({ status: 403, json: { error: 'Accès retiré.' } }),
    )
    await page.locator('.sync-state').click()
    await expect(page.getByRole('heading', { name: 'Cabinet indisponible' })).toBeVisible()
    await expect(page.getByText('Alice Exemple', { exact: true })).toHaveCount(0)
    await expect(page.getByText('Synchronisation interrompue')).toHaveCount(0)
  } finally {
    await removeTestAccount(account)
  }
})
