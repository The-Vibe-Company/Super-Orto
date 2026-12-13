import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import { exerciseTopic, workshops, workshopLink } from '../src/lib/workshops'

async function accessible(page: Page) {
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(
    audit.violations.map((v) => [
      v.id,
      v.nodes.slice(0, 2).map((n) => n.target + ' ' + n.failureSummary),
    ]),
  ).toEqual([])
}
test('Trois moments de la journée proposent chacun quatre aperçus et un lien sans aucune donnée de dossier', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(50000)
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  const writes: string[] = []
  page.on('request', (req) => {
    if (req.method() !== 'GET') writes.push(req.method())
  })
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/#fonctionnalites')
  for (const [i, w] of workshops.entries()) {
    const choose = page.locator('.scene-nav button').nth(i)
    await choose.click()
    const link = page.getByRole('link', { name: 'Essayer les 4 gestes · ' + w.label })
    await expect(link).toHaveAttribute('href', workshopLink(w))
    await link.click()
    await expect(page).toHaveURL(baseURL + workshopLink(w))
    await expect(button(page, 'Commencer les 4 gestes')).toBeInViewport()
    for (const [idx, s] of w.steps.entries()) {
      await expect(page.getByRole('combobox')).toHaveValue('visite-' + w.slug)
      await expect(page.locator('.gate-monitor img')).toHaveAttribute(
        'src',
        '/visite/' + s.topic + '.webp',
      )
      await expect(page.locator('.gate-controls')).toContainText('0' + (idx + 1) + ' / 04')
      await expect(
        page.getByRole('link', { name: 'Découvrir l’écran ' + exerciseTopic(s).label }),
      ).toBeVisible()
      await noOverflow(page)
      await button(page, 'Écran suivant').click()
    }
    await button(page, 'Copier le lien de la démo').click()
    await expect(page.getByLabel('Lien public vers la démo')).toHaveValue(baseURL + workshopLink(w))
    await page.getByRole('link', { name: 'Retour à la visite' }).click()
    await expect(choose).toHaveAttribute('aria-pressed', 'true')
  }
  await page.goto('/demo?visite=soins&nom=patient&module=journee#confidentiel')
  await button(page, 'Copier le lien de la démo').click()
  await expect(page.getByLabel('Lien public vers la démo')).toHaveValue(
    baseURL + workshopLink(workshops[1]),
  )
  await page.getByRole('combobox').selectOption('agenda')
  await expect(button(page, 'Ouvrir la démo')).toBeVisible()
  await page.getByRole('combobox').selectOption('visite-gestion')
  await expect(button(page, 'Commencer les 4 gestes')).toBeVisible()
  expect(writes).toEqual([])
})

test('Les douze gestes sont réalisables dans un seul cabinet fictif, avec repères au clavier et reprise, sans écriture métier', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(105000)
  const writes: string[] = []
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const bar = page.locator('.workshop')
  const summary = page.getByRole('dialog', { name: 'Votre visite' })
  const control = (name: string) => bar.getByRole('button', { name, exact: true })
  const clean = () =>
    page.request.post('/api/auth/delete-anonymous-user', { data: {}, headers: { origin: baseURL! } })
  await page.setViewportSize({ width: 1440, height: 960 })
  try {
    await page.goto(workshopLink(workshops[0]))
    await button(page, 'Commencer les 4 gestes').click()
    await expect(bar).toBeVisible()
    page.on('request', (r) => {
      if (r.method() !== 'GET') writes.push(r.method() + ' ' + new URL(r.url()).pathname)
    })
    for (const [i, w] of workshops.entries()) {
      if (i) await summary.getByRole('button', { name: w.label }).click()
      if (i === 1) await page.setViewportSize({ width: 390, height: 844 })
      if (i === 2) await page.setViewportSize({ width: 320, height: 640 })
      for (const [idx, s] of w.steps.entries()) {
        await expect(bar).toHaveAttribute('data-step', String(idx + 1))
        await expect(bar).toContainText(s.title)
        const target = page.locator('[data-exercise="' + s.target + '"]').first()
        await expect(target).toBeVisible()
        await noOverflow(page)
        if (!idx) await accessible(page)
        await control('Me montrer').click()
        await expect(target).toHaveAttribute('data-exercise-hint', 'true')
        await expect(target).toBeFocused()
        await expect(target).toBeInViewport()
        await page.keyboard.press('Enter')
        const modal = (
          {
            family: 'Planifier ensemble',
            present: 'Présenter le suivi',
            compare: 'Comparer deux images',
          } as Record<string, string>
        )[s.target]
        if (modal) {
          const opened = page.getByRole('dialog', { name: modal, exact: true })
          await expect(opened).toBeVisible()
          await opened.getByRole('button', { name: 'Fermer', exact: true }).click()
          await expect(opened).toHaveCount(0)
        } else await expect(target).toHaveAttribute('aria-pressed', 'true')
        await expect(bar).toHaveAttribute('data-completed', 'true')
        await expect(bar).toContainText(s.result)
        await noOverflow(page)
        if (s.target === 'late') {
          await page.reload()
          await expect(bar).toHaveAttribute('data-completed', 'true')
          await expect(bar).toContainText(s.title)
          const state = JSON.parse((await page.evaluate(() => sessionStorage.getItem('orto.workshop')))!)
          expect(Object.keys(state).sort()).toEqual(['done', 'index', 'slug', 'until'])
          expect(state.done).toEqual([true, true, false, false])
        }
        await control(idx === 3 ? 'Terminer' : 'Suite').click()
      }
      await expect(summary).toContainText('4 gestes effectués sur 4')
      await expect(summary).toHaveCSS('animation-name', 'none')
      await expect(summary).toHaveCSS('opacity', '1')
      await expect(summary.locator('.workshop-results button')).toHaveCount(4)
      await noOverflow(page)
      await accessible(page)
    }
    await summary.getByRole('button', { name: 'Explorer librement' }).click()
    await expect(bar).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Activité', exact: true })).toBeVisible()
    await expect(bar).toHaveCount(0)
    expect(errors).toEqual([])
    expect(writes).toEqual([])
  } finally {
    await clean()
  }
})

test('Passer une étape, revenir sur ses pas, arrêter la visite et rouvrir une rubrique sans guide', async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 375, height: 720 })
  const bar = page.locator('.workshop')
  try {
    await page.goto('/demo?visite=soins')
    await button(page, 'Commencer les 4 gestes').click()
    await button(page, 'Passer').click()
    await expect(bar).toContainText('Superposer deux photos')
    await button(page, 'Étape précédente').click()
    await expect(bar).toContainText('Remonter le temps en 3D')
    await page.goto('/app/taches')
    await button(page, 'Me montrer').click()
    await expect(page.locator('[data-exercise=versions]')).toBeFocused()
    await expect(bar).toHaveAttribute('data-completed', 'false')
    for (let i = 0; i < 4; i++) await bar.getByRole('button', { name: 'Passer' }).click()
    const summary = page.getByRole('dialog', { name: 'Votre visite' })
    await expect(summary).toContainText('0 geste effectué sur 4')
    await summary.getByRole('button', { name: /Superposer deux photos/ }).click()
    await expect(bar).toContainText('Superposer deux photos')
    await button(page, 'Arrêter la visite').click()
    await page.reload()
    await expect(button(page, 'Comparer')).toBeVisible()
    await expect(bar).toHaveCount(0)
    await page.goto('/demo?visite=gestion')
    await button(page, 'Commencer les 4 gestes').click()
    await expect(bar).toContainText('Vérifier le laboratoire')
    await page.goto('/demo?module=agenda')
    await button(page, 'Reprendre ma démo').click()
    await expect(button(page, 'Semaine')).toBeVisible()
    await expect(bar).toHaveCount(0)
  } finally {
    await page.request.post('/api/auth/delete-anonymous-user', {
      data: {},
      headers: { origin: baseURL! },
    })
  }
})

test('Un compte personnel ne reçoit aucune visite, même via un lien de démo guidée', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!)
  try {
    await page.goto('/demo?visite=soins')
    await expect(button(page, 'Commencer les 4 gestes')).toHaveCount(0)
    await button(page, 'Retrouver mon cabinet').click()
    await expect(button(page, 'Charger les exemples')).toBeVisible()
    await expect(page.locator('.workshop')).toHaveCount(0)
    expect(await (await account.api.get(account.root + '/patients')).json()).toHaveLength(0)
  } finally {
    await removeTestAccount(account)
  }
})
