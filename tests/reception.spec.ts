import { expect, test } from '@playwright/test'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { ticketNumber, type DisplayView } from '../shared/reception'
import type { Visit } from '../shared/planning'
import { today } from '../shared/dates'

test('Salle d’attente · appel anonyme sur un second écran, installation et révocation', async ({
  page,
  baseURL,
  browser,
}) => {
  const account = await connect(page, baseURL!)
  const { api, root } = account
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  })
  const screen = await context.newPage()
  const errors: string[] = []
  screen.on('pageerror', (err) => errors.push(err.message))
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    const person = await (
      await api.post(root + '/patients', { data: { firstName: 'Liv', lastName: 'Fictif' } })
    ).json()
    const appointment = await api.post(root + '/visits', {
      data: {
        slot: {
          kind: 'Premier bilan',
          patientId: person.id,
          practitionerId: null,
          day: today(),
          minute: 600,
          length: 30,
          chair: 2,
          remark: 'Libellé privé',
        },
      },
    })
    const [v]: Visit[] = await appointment.json()
    await page.goto('/app/accueil')
    await page.getByRole('button', { name: /^Écran d’appel/ }).click()
    await button(page, 'Activer l’écran d’appel').click()
    const link = page.getByRole('link', { name: 'Ouvrir l’écran' })
    await expect(link).toBeVisible()
    const url = (await link.getAttribute('href'))!
    const key = new URL(url).hash.slice(1)
    await screen.goto(url)
    await expect(screen.getByText('Bienvenue', { exact: false })).toBeVisible()
    expect(new URL(screen.url()).hash).toBe('')
    await button(screen, 'Changer d’ambiance').click()
    await expect(screen.locator('main')).toHaveClass(/scene-1/)
    await button(screen, 'Changer d’ambiance').click()
    await button(screen, 'Changer d’ambiance').click()
    await page.keyboard.press('Escape')
    await button(page, 'Arrivé').click()
    await expect(page.locator('.ticket-row')).toContainText('A01')
    await button(page, 'Appeler').click()
    await expect(page.locator('.ticket-row')).toContainText('Appel en cours')
    const view = () =>
      context.request.post('/api/screen/view', { headers: { origin: baseURL! }, data: { key } })
    const publicView: DisplayView = await (await view()).json()
    expect(Object.keys(publicView)).toEqual(['calls'])
    expect(Object.keys(publicView.calls[0]).sort()).toEqual(['calledAt', 'chair', 'ticket'])
    const number = ticketNumber(publicView.calls[0].ticket)
    await expect(screen.getByText(number)).toBeVisible({ timeout: 8000 })
    await expect(screen.getByRole('heading')).toContainText('Fauteuil 2')
    await expect(screen.locator('main')).not.toContainText('Fictif')
    if (process.env.SCREENSHOTS) await screen.screenshot({ path: 'tmp/display-1440.png' })
    await screen.setViewportSize({ width: 360, height: 780 })
    await noOverflow(screen)
    await noOverflow(page)
    if (process.env.SCREENSHOTS) {
      await screen.screenshot({ path: 'tmp/display-360.png' })
      await page.screenshot({ path: 'tmp/reception-390.png', fullPage: true })
    }
    await button(page, 'Installer').click()
    await expect(page.locator('.ticket-row')).toHaveCount(0)
    expect(await (await view()).json()).toEqual({ calls: [] })
    const update: Visit[] = await (await api.get(root + '/visits')).json()
    expect(update[0]).toMatchObject({ status: 'seated', calledAt: null, ticket: null })
    expect(
      (
        await api.post(root + '/visits/' + v.id + '/call', {
          data: { version: update[0].version, active: true },
        })
      ).status(),
    ).toBe(409)
    await page.getByRole('button', { name: /^Écran d’appel/ }).click()
    await button(page, 'Déconnecter').click()
    await button(page, 'Couper l’affichage').click()
    await expect(button(page, 'Activer l’écran d’appel')).toBeVisible()
    expect((await view()).status()).toBe(410)
    await expect(screen.locator('main')).toContainText('Écran déconnecté', { timeout: 8500 })
    expect(errors).toEqual([])
  } finally {
    await context.close()
    await removeTestAccount(account)
  }
})
test('Deux appels simultanés sur un même fauteuil sont départagés au cabinet', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!)
  const { api, root } = account
  try {
    const waiting: Visit[] = []
    for (const [index, name] of ['Nina', 'Maël'].entries()) {
      const { id: patientId } = await (
        await api.post(root + '/patients', { data: { firstName: name, lastName: 'Fictif' } })
      ).json()
      const [visit] = await (
        await api.post(root + '/visits', {
          data: {
            slot: {
              patientId,
              practitionerId: null,
              day: today(),
              minute: 600 + index * 30,
              length: 30,
              chair: 1,
              kind: 'Contrôle',
            },
          },
        })
      ).json()
      const reply = await api.patch(root + '/visits/' + visit.id + '/status', {
        data: { status: 'waiting', version: visit.version },
      })
      expect(reply.status()).toBe(200)
      waiting.push(await reply.json())
    }
    expect(waiting.map((v) => v.ticket)).toEqual([1, 2])
    const calls = await Promise.all(
      waiting.map((v) =>
        api.post(root + '/visits/' + v.id + '/call', { data: { active: true, version: v.version } }),
      ),
    )
    expect(calls.map((r) => r.status()).sort()).toEqual([200, 409])
    const denied = waiting[calls.findIndex((r) => r.status() === 409)]
    expect(
      (
        await api.patch(root + '/visits/' + denied.id + '/status', {
          data: { status: 'seated', version: denied.version },
        })
      ).status(),
    ).toBe(409)
  } finally {
    await removeTestAccount(account)
  }
})
