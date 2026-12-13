import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { noOverflow } from './fixture'

function scene(page: Page) {
  const view = page.locator('#famille')
  const phone = view.getByRole('group', { name: 'Téléphone de la famille' })
  const desk = view.getByRole('group', { name: 'À la réception' })
  const action = (name: string) => view.getByRole('button', { name, exact: true })
  const press = async (name: string) => action(name).click()
  return { view, phone, desk, action, press }
}

for (const width of [320, 390, 1440]) {
  test('Famille · de la confirmation de Jade au choix de Zoé à ' + width + ' px', async ({ page }) => {
    const calls: string[] = []
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/')) calls.push(request.method())
    })
    await page.setViewportSize({ width, height: width === 320 ? 568 : 840 })
    await page.goto('/#famille')
    const { view, phone, desk, press, action } = scene(page)
    await expect(phone).toBeInViewport({ timeout: 14000 })
    await expect(desk).toContainText('À confirmer')
    await press('Confirmer ma présence')
    await expect(desk).toContainText('Confirmé')
    await expect(phone).toContainText('Présence confirmée')
    await expect(action('Passer au jour J')).toBeInViewport()
    await press('Passer au jour J')
    await expect(action('Signaler mon arrivée')).toBeInViewport()
    await press('Signaler mon arrivée')
    await press('Retour')
    await expect(desk).toContainText('Attendue')
    await press('Signaler mon arrivée')
    await press('Oui, je suis sur place')
    await expect(desk).toContainText('A01')
    await expect(phone).toContainText('Arrivée enregistrée')
    await expect(action('Appeler Jade au fauteuil 1')).toBeInViewport()
    await press('Appeler Jade au fauteuil 1')
    await expect(phone).toContainText('Fauteuil 1')
    await expect(phone.getByText('C’est à vous')).toBeInViewport()
    await press('Voir le rendez-vous de Zoé')
    await expect(desk).toContainText('2 horaires proposés')
    await press('16:30')
    await press('Changer d’horaire')
    await press('17:30')
    await expect(desk).toContainText('2 horaires proposés')
    await press('Confirmer la réservation')
    await expect(desk).toContainText('9 déc. · 17:30')
    await press('Jade')
    await expect(phone).toContainText('Fauteuil 1')
    await press('Zoé')
    await expect(phone).toContainText('17:30')
    await press('Recommencer la scène famille')
    await expect(desk).toContainText('À confirmer')
    await press('Zoé')
    await expect(action('16:30')).toBeVisible()
    await expect(view.getByRole('link', { name: 'Découvrir l’espace famille' })).toHaveAttribute(
      'href',
      '/fonctionnalites/familles',
    )
    await noOverflow(page)
    expect(calls).toEqual([])
  })
}

test('Famille · navigation au clavier et contrôle du verso sans accélération graphique', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'connection', { value: { saveData: true } }),
  )
  await page.setViewportSize({ width: 375, height: 740 })
  await page.goto('/#famille')
  const { phone, action, desk } = scene(page)
  await expect(page.locator('.hand-stage')).toHaveAttribute('data-shell', 'plain')
  await action('Retourner le téléphone').press('Enter')
  await expect(phone).toHaveCount(0)
  await expect(action('Voir l’écran des rendez-vous')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(phone).toBeVisible()
  await action('Confirmer ma présence').press('Tab')
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Enter')
  await expect(action('Passer au jour J')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(action('Signaler mon arrivée')).toBeFocused()
  await expect(desk).toContainText('Attendue')
  await noOverflow(page)
})

test('Famille · glisser dans les deux sens, reflets, perte du contexte et retour au scénario', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Le contexte WebGL du navigateur de test est nécessaire.')
  await page.goto('/#famille')
  const { phone, action, desk, press } = scene(page)
  const stage = page.locator('.hand-stage')
  await expect(stage).toHaveAttribute('data-shell', 'silver', { timeout: 14000 })
  const box = (await stage.boundingBox())!
  const model = stage.locator('.hand-model')
  const initial = await model.getAttribute('style')
  const drag = async (by: number) => {
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.22)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.5 + by, box.y + box.height * 0.22, { steps: 10 })
    await page.mouse.up()
  }
  await drag(-160)
  await expect(phone).toHaveCount(0)
  await expect(action('Voir l’écran des rendez-vous')).toBeVisible()
  expect(await model.getAttribute('style')).not.toBe(initial)
  await drag(164)
  await expect(action('Confirmer ma présence')).toBeVisible()
  await press('Confirmer ma présence')
  await stage
    .locator('canvas')
    .evaluate((node: HTMLCanvasElement) =>
      node.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext(),
    )
  await expect(stage).toHaveAttribute('data-shell', 'plain')
  await expect(desk).toContainText('Confirmé')
  await press('Passer au jour J')
  await expect(action('Signaler mon arrivée')).toBeVisible()
})

test('Famille · les commandes et les statuts restent lisibles sur les deux faces', async ({ page }) => {
  await page.goto('/#famille')
  const { phone, press } = scene(page)
  await expect(phone).toBeVisible()
  for (const name of [
    '',
    'Confirmer ma présence',
    'Passer au jour J',
    'Signaler mon arrivée',
    'Oui, je suis sur place',
    'Appeler Jade au fauteuil 1',
    'Zoé',
    '17:30',
    'Retourner le téléphone',
  ]) {
    if (name) await press(name)
    const result = await new AxeBuilder({ page })
      .include('#famille')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    const issues = result.violations.map((v) => [
      v.id,
      v.nodes.slice(0, 2).map((n) => [n.target, n.failureSummary]),
    ])
    expect.soft(issues, name).toEqual([])
  }
})
test('Le dossier de chaque sœur retrouve son rendez-vous et les aligneurs suivent la progression', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#outils')
  const search = page.locator('.demo-search')
  const { phone, press, action } = scene(page)
  await search.getByRole('button', { name: /Zoé Martin/ }).click()
  await search.getByRole('link', { name: 'Voir côté famille' }).click()
  await expect(action('Zoé')).toHaveAttribute('aria-pressed', 'true')
  await press('16:30')
  await press('Confirmer la réservation')
  await page.getByRole('button', { name: /Suivi des aligneurs/ }).click()
  await page.getByRole('button', { name: 'Aligneur suivant' }).click()
  await page.keyboard.press('Escape')
  await search.getByRole('button', { name: 'Résultats' }).click()
  await search.getByRole('button', { name: /Jade Martin/ }).click()
  await expect(search).toContainText('9 / 14')
  await search.getByRole('link', { name: 'Voir côté famille' }).click()
  await expect(action('Jade')).toHaveAttribute('aria-pressed', 'true')
  await expect(action('Confirmer ma présence')).toBeVisible()
  await press('Zoé')
  await expect(phone).toContainText('16:30')
  await expect(phone).toContainText('Présence confirmée')
})
