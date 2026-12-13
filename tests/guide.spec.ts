import { test, expect } from '@playwright/test'
import { topics, guidePath } from '../shared/guide'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import type { PatientSummary } from '../shared/models'

test('Une visite sur les écrans du cabinet, zoom, repères, clavier et partage d’une vue précise', async ({
  page,
  baseURL,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value: string) => {
          document.body.dataset.copied = value
        },
      },
    }),
  )
  await page.setViewportSize({ width: 1440, height: 950 })
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/')
  await page.locator('.land-header').getByRole('link', { name: 'Fonctionnalités' }).click()
  const nav = page.getByRole('navigation', { name: 'Écrans du logiciel' })
  await expect(nav.getByRole('link')).toHaveCount(topics.length)
  await expect(button(page, 'Vue ordinateur')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('ArrowLeft')
  await expect(page).toHaveURL(/fonctionnalites\/bilan/)
  await button(page, 'Écran suivant').click()
  await expect(page).toHaveURL(/fonctionnalites\/journee/)
  for (const t of topics) {
    await nav.getByRole('link', { name: t.label, exact: true }).click()
    await expect(page.locator('.guide-intro h1')).toBeVisible()
    const picture = page.locator('.guide-lens img')
    await expect(picture).toHaveAttribute('src', '/visite/' + t.slug + '.webp')
    await picture.evaluate((img: HTMLImageElement) => img.decode())
    await page.locator('.guide-point').nth(1).click()
    await expect(page.locator('.guide-facts .open')).toBeVisible()
    await button(page, 'Vue téléphone').click()
    await expect(picture).toHaveAttribute('src', '/visite/' + t.slug + '-mobile.webp')
    await picture.evaluate((img: HTMLImageElement) => img.decode())
    await expect(page.getByRole('link', { name: 'Essayer cet écran' })).toHaveAttribute(
      'href',
      '/demo?module=' + t.slug,
    )
    await button(page, 'Vue ordinateur').click()
    await noOverflow(page)
  }
  await nav.getByRole('link', { name: 'Familles', exact: true }).click()
  await button(page, 'Vue téléphone').click()
  await page.locator('.guide-point').nth(1).click()
  await button(page, 'Copier le lien').click()
  const copied = await page.locator('body').getAttribute('data-copied')
  expect(copied).toBe(baseURL + '/fonctionnalites/familles?ecran=mobile&repere=2')
  await page.setViewportSize({ width: 320, height: 780 })
  await page.goto(copied!)
  await expect(page.getByRole('status')).toContainText('Des visites groupées')
  await noOverflow(page)
  await button(page, 'Fermer le détail').click()
  await button(page, 'Agrandir l’aperçu').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await button(page, 'Zoomer').click()
  await expect(button(page, 'Ajuster à la fenêtre')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await noOverflow(page)
  expect(errors).toEqual([])
})

test('Chaque aperçu retrouve le bon module de la même démonstration temporaire', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(100000)
  const transfers: string[] = []
  page.on('request', (req) => {
    if (req.method() !== 'GET' && /\/transfer\//.test(new URL(req.url()).pathname))
      transfers.push(req.method())
  })
  const headers = { origin: baseURL! }
  const api = page.request
  try {
    await page.setViewportSize({ width: 375, height: 820 })
    await page.goto('/fonctionnalites/familles')
    await page.getByRole('link', { name: 'Essayer cet écran' }).click()
    await button(page, 'Ouvrir la démo').click()
    await expect(button(page, 'Planifier ensemble')).toBeVisible()
    const me = await (await api.get('/api/me')).json()
    expect(me.user.demoUntil).toBeTruthy()
    const patients: PatientSummary[] = await (
      await api.get('/api/clinics/' + me.clinics[0].id + '/patients')
    ).json()
    for (const t of topics) {
      await page.goto('/demo?module=' + t.slug)
      await button(page, 'Reprendre ma démo').click()
      await expect(page).toHaveURL(baseURL + guidePath(t, patients))
      if (t.slug === 'imagerie') {
        await expect(page.getByRole('dialog', { name: 'Exploration 3D' })).toBeVisible()
        await page.keyboard.press('Escape')
      } else if (t.slug === 'schema') {
        await expect(page.locator('.oto-rail button')).toHaveCount(32)
        await expect(button(page, 'Vue 3D')).toHaveAttribute('aria-pressed', 'true')
      } else if (t.slug === 'chronologie') {
        await expect(page.locator('.trace-chart')).toBeVisible()
      } else if (t.slug === 'disponibilites') {
        await expect(button(page, 'Après 16 h')).toBeVisible()
      } else if (t.slug === 'departs') {
        await expect(page.locator('.exit-ticket')).toContainText('Jade Martin')
        await expect(button(page, 'Je m’en occupe')).toBeEnabled()
      } else if (t.slug === 'couleurs') {
        await expect(page.locator('.wish-detail button')).toHaveCount(12, { timeout: 10000 })
        await button(page, 'Séparer').click()
        await expect(button(page, 'Réunir')).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(page.getByRole('dialog')).toHaveCount(0)
        await expect(page).toHaveURL(baseURL + '/app/familles?vue=couleurs')
        await expect(page.locator('.wish-item')).toHaveCount(3)
        await page.reload()
        await expect(page.locator('.wish-item')).toHaveCount(3)
        await expect(page.getByRole('dialog')).toHaveCount(0)
      } else if (t.slug === 'reprise') {
        await expect(page.locator('.oi-line.selected.ready')).toHaveCount(3, { timeout: 14000 })
        await button(page, 'Changer les fichiers').click()
        await expect(button(page, 'Essayer avec 3 documents')).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(page).toHaveURL(baseURL + '/app/reprise?vue=files')
        await button(page, 'Importer les documents').click()
        await expect(button(page, 'Essayer avec 3 documents')).toBeVisible()
        await page.keyboard.press('Escape')
      } else if (t.slug === 'consultation') {
        await expect(page.getByRole('dialog', { name: 'Présenter le suivi' })).toBeVisible()
        await button(page, 'Fermer').click()
        await expect(page.getByRole('heading', { name: 'Louise Moreau' })).toBeVisible()
      } else await expect(page.locator('main h1').first()).toBeVisible()
      await noOverflow(page)
    }
    await page.goto('/demo?module=autre')
    await button(page, 'Reprendre ma démo').click()
    await expect(page).toHaveURL(baseURL + '/app/aujourdhui')
    expect(transfers).toEqual([])
    expect((await (await api.get('/api/me')).json()).user.id).toBe(me.user.id)
  } finally {
    await api.post('/api/auth/delete-anonymous-user', { data: {}, headers })
  }
})

test('Un utilisateur déjà connecté ne reçoit aucun dossier de démo via une visite ciblée', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!)
  try {
    await page.goto('/demo?module=imagerie')
    await button(page, 'Retrouver mon cabinet').click()
    await expect(button(page, 'Charger les exemples')).toBeVisible()
    await page.goto('/app/reprise?vue=files&exemple=1')
    await expect(button(page, 'Importer les documents')).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.goto('/app/familles?vue=couleurs&exemple=1')
    await expect(page.getByText('Première palette', { exact: true })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await (await account.api.get(account.root + '/patients')).json()).toEqual([])
  } finally {
    await removeTestAccount(account)
  }
})
