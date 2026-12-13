import { expect, test } from '@playwright/test'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { guestHours, type Identity } from '../shared/models'
import type { ColourWish } from '../shared/colours'

for (const width of [1440, 375]) {
  test('Essai individuel sans inscription à ' + width + ' px', async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await page.getByRole('link', { name: 'Voir la démo', exact: true }).click()
    await expect(button(page, 'Ouvrir la démo')).toBeEnabled()
    await noOverflow(page)
    await button(page, 'Ouvrir la démo').click()
    await expect(page.getByRole('heading', { name: /Bonjour, Camille|Bonsoir, Camille/ })).toBeVisible()
    const headers = { origin: baseURL! }
    const api = page.request
    try {
      const me: Identity = await (await api.get('/api/me')).json()
      expect(me.user.demoUntil).toBeTruthy()
      expect(me.mailAvailable).toBe(false)
      expect(me.user.email).toBe('')
      const lifespan = Date.parse(me.user.demoUntil!) - Date.now()
      expect(lifespan).toBeGreaterThan((guestHours * 3600 - 120) * 1000)
      expect(lifespan).toBeLessThan((guestHours * 3600 + 120) * 1000)
      const root = '/api/clinics/' + me.clinics[0].id
      const patients = await (await api.get(root + '/patients')).json()
      expect(patients).toHaveLength(16)
      const colours: ColourWish[] = await (await api.get(root + '/colours')).json()
      expect(colours).toHaveLength(3)
      expect(colours.every((w) => w.style && w.reviewedAt && !w.linkId)).toBe(true)
      const family = await api.post(root + '/families', {
        headers,
        data: { days: 30, patients: [{ id: patients[0].id, alias: 'Enfant' }] },
      })
      expect(family.status()).toBe(201)
      const link = await family.json()
      expect(Date.parse(link.expiresAt)).toBe(Date.parse(me.user.demoUntil!))
      await noOverflow(page)
      await page.getByRole('link', { name: 'Voir en 3D' }).click()
      await expect(page.getByRole('dialog', { name: 'Exploration 3D' })).toBeVisible()
      await expect(button(page, 'Rotation')).toBeVisible()
      await page.keyboard.press('Escape')
      await page.goto('/app')
      await button(page, 'Commencer la visite').click()
      await expect(page).toHaveURL(/agenda/)
      for (const to of [
        'accueil',
        'parcours',
        'schema',
        'documents',
        'famille',
        'finances',
        'activite',
      ]) {
        await noOverflow(page)
        await button(page, 'Suite').click()
        await expect(page).toHaveURL(new RegExp(to))
      }
      await button(page, 'Terminer').click()
      await expect(page).toHaveURL(/aujourdhui/)
      await page.goto('/demo')
      await button(page, 'Reprendre ma démo').click()
      await expect(page).toHaveURL(/aujourdhui/)
      expect((await (await api.get('/api/me')).json()).user.id).toBe(me.user.id)
      await page.locator('.trial-bar').getByRole('button', { name: 'Quitter la démo' }).click()
      await button(page, 'Fermer et effacer').click()
      await expect(page).toHaveURL(baseURL! + '/')
      expect((await api.get('/api/me')).status()).toBe(401)
      const closed = await api.post('/api/family/view', { headers, data: { key: link.key } })
      expect(closed.ok()).toBe(false)
    } finally {
      if ((await api.get('/api/me')).ok())
        await api.post('/api/auth/delete-anonymous-user', { data: {}, headers })
    }
  })
}
test('Un compte existant garde son propre cabinet lors d’une visite de /demo', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!)
  try {
    await page.goto('/demo')
    await expect(button(page, 'Retrouver mon cabinet')).toBeVisible()
    await button(page, 'Retrouver mon cabinet').click()
    await expect(button(page, 'Charger les exemples')).toBeVisible()
    expect(await (await account.api.get(account.root + '/patients')).json()).toHaveLength(0)
    expect((await account.api.post('/api/auth/sign-in/anonymous', { data: {} })).status()).toBe(409)
    expect((await (await account.api.get('/api/me')).json()).clinics[0].id).toBe(account.clinic)
  } finally {
    await removeTestAccount(account)
  }
})

test('Créer son espace après la démo laisse la visite des autres intacte', async ({
  page,
  baseURL,
  browser,
}) => {
  const second = await browser.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL! } })
  const headers = { origin: baseURL! }
  try {
    await page.goto('/demo')
    await button(page, 'Ouvrir la démo').click()
    await expect(button(page, 'Commencer la visite')).toBeVisible()
    const first: Identity = await (await page.request.get('/api/me')).json()
    expect((await second.request.post('/api/auth/sign-in/anonymous', { data: {} })).status()).toBe(200)
    const other: Identity = await (await second.request.get('/api/me')).json()
    expect(first.clinics[0].id).not.toBe(other.clinics[0].id)
    const original = '/api/clinics/' + first.clinics[0].id
    const parallel = '/api/clinics/' + other.clinics[0].id
    expect((await second.request.get(original + '/patients')).status()).toBe(404)
    await button(page, 'Créer mon compte').click()
    await button(page, 'Continuer vers l’inscription').click()
    await expect(page).toHaveURL(/inscription/)
    expect((await page.request.get('/api/me')).status()).toBe(401)
    expect(await (await second.request.get(parallel + '/patients')).json()).toHaveLength(16)
  } finally {
    await second.request.post('/api/auth/delete-anonymous-user', { data: {} })
    await second.close()
    if ((await page.request.get('/api/me')).ok())
      await page.request.post('/api/auth/delete-anonymous-user', { data: {}, headers })
  }
})
