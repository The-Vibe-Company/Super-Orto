import { test, expect, type Page } from '@playwright/test'
import { button, noOverflow } from './fixture'
import { rooms, poster, address } from '../src/maquette/places'
import { preview } from '../shared/azur'
import { miniatureAddress } from '../src/maquette/miniature'

const visit = (p: Page) => p.locator('.pavilion')
const model = (p: Page) => p.getByRole('slider', { name: 'Rotation du cabinet en 3D' })
const stable = async (p: Page) =>
  expect(visit(p)).toHaveAttribute('data-state', 'live', { timeout: 15000 })
async function readyImage(p: Page) {
  await visit(p)
    .locator('.pv-art img')
    .evaluate((img: HTMLImageElement) => img.decode())
}
test('Cabinet 3D · ouverture différée, caméra au clavier et à la souris, parcours et partage', async ({
  page,
  context,
  baseURL,
}) => {
  test.setTimeout(50000)
  const requested: string[] = [],
    failures: string[] = []
  page.on('request', (req) => requested.push(new URL(req.url()).pathname))
  page.on('pageerror', (err) => failures.push(err.message))
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value: string) => {
          document.body.dataset.clip = value
        },
      },
    }),
  )
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto('/')
  await expect(button(page, 'Animer la dent')).toBeVisible({ timeout: 15000 })
  expect(requested.filter((s) => /\.pack$|pavillon\/|loader\.worker/.test(s))).toEqual([])
  await page.locator('.land-header').getByRole('link', { name: 'Cabinet 3D' }).click()
  await stable(page)
  await expect(visit(page)).toBeInViewport({ ratio: 0.9 })
  const view = model(page)
  const pixels = () => view.screenshot()
  const day = await pixels()
  const first = await view.getAttribute('aria-valuenow')
  expect(first).toBe('28')
  await view.press('ArrowLeft')
  await expect(view).not.toHaveAttribute('aria-valuenow', first!)
  expect((await pixels()).equals(day)).toBe(false)
  await view.press('Home')
  await expect(view).toHaveAttribute('aria-valuenow', '28')
  const b = (await view.boundingBox())!
  await page.mouse.move(b.x + b.width * 0.76, b.y + b.height * 0.255)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width * 0.49, b.y + b.height * 0.49, { steps: 5 })
  await page.mouse.up()
  await expect(view).not.toHaveAttribute('aria-valuenow', '28')
  await button(page, 'Recentrer la maquette').click()
  await expect(view).toHaveAttribute('aria-valuenow', '28')
  await button(page, 'Soir').click()
  await expect(visit(page)).toHaveAttribute('data-mode', 'soir')
  await expect.poll(async () => !(await pixels()).equals(day)).toBe(true)
  await page.getByRole('button', { name: 'Explorer la pièce 03 Salle de soins' }).press('Enter')
  await expect(button(page, 'Vue d’ensemble')).toBeFocused()
  await expect(model(page)).toHaveAttribute('aria-valuenow', '18')
  await button(page, 'Copier le lien de la visite').click()
  const link = '/cabinet-3d?piece=soins&heure=soir'
  await expect(page.locator('body')).toHaveAttribute('data-clip', baseURL + link)
  await expect(page.getByRole('link', { name: 'Agrandir la visite 3D' })).toHaveAttribute('href', link)
  await page.getByRole('link', { name: 'Agrandir la visite 3D' }).click()
  // The home page may still be visible while React loads the expanded route.
  await expect(page.locator('.pv-page')).toHaveAttribute('data-state', 'live', { timeout: 15000 })
  await expect(page).toHaveURL(link)
  await expect(page.getByRole('heading', { level: 1, name: 'La salle de soins.' })).toBeVisible()
  await expect(button(page, 'Soir')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Pièce suivante').click()
  await expect(visit(page)).toHaveAttribute('data-place', 'laboratoire')
  await button(page, 'Pièce précédente').click()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Salle de soins')).toBeFocused()
  for (const room of rooms) {
    await button(page, room.label).click()
    await expect(visit(page)).toHaveAttribute('data-place', room.slug)
    for (const [key, label] of room.actions)
      await expect(visit(page).getByRole('link', { name: label })).toHaveAttribute(
        'href',
        '/demo?module=' + key,
      )
    await button(page, 'Vue d’ensemble').click()
  }
  expect(requested.filter((p) => p.startsWith('/api/'))).toEqual([])
  expect(failures).toEqual([])
  const other = await context.newPage()
  try {
    await other.setViewportSize({ width: 390, height: 844 })
    await other.goto(link)
    await stable(other)
    await expect(visit(other)).toHaveAttribute('data-mode', 'soir')
    await other.getByRole('link', { name: 'Présenter la consultation' }).click()
    await expect(other).toHaveURL('/demo?module=consultation')
    await expect(button(other, 'Ouvrir la démo')).toBeVisible()
  } finally {
    await other.close()
  }
})
test('Cabinet 3D · les pièces et les deux éclairages restent utilisables en images seules', async ({
  page,
}) => {
  const requests: string[] = []
  page.on('request', (req) => requests.push(new URL(req.url()).pathname))
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (kind: string, ...args: unknown[]) {
        return kind === 'webgl2' ? null : Reflect.apply(get, this, [kind, ...args])
      },
    })
    Object.defineProperty(navigator, 'clipboard', { value: undefined })
  })
  await page.goto('/cabinet-3d?piece=introuvable&heure=soir&ref=incorrecte')
  await expect(visit(page)).toHaveAttribute('data-state', 'still')
  await expect(model(page)).toHaveCount(0)
  await button(page, 'Copier le lien de la visite').click()
  await expect(page.getByLabel('Adresse de la visite')).toHaveValue(
    /^https?:\/\/[^/]+\/cabinet-3d\?heure=soir$/,
  )
  await button(page, 'Fermer le lien').click()
  for (const [width, height] of [
    [320, 644],
    [360, 720],
    [390, 844],
    [768, 1024],
    [844, 390],
    [851, 718],
    [1024, 768],
    [1440, 960],
  ]) {
    await page.setViewportSize({ width, height })
    await readyImage(page)
    await noOverflow(page)
    for (const room of rooms) await expect(button(page, room.label)).toBeVisible()
  }
  await page.setViewportSize({ width: 320, height: 680 })
  for (const evening of [true, false]) {
    await button(page, evening ? 'Soir' : 'Jour').click()
    await readyImage(page)
    for (const room of rooms) {
      await visit(page)
        .locator('[data-pv-pin=' + room.slug + ']')
        .click()
      await expect(visit(page).locator('img')).toHaveAttribute(
        'src',
        poster({ place: room.slug, evening }),
      )
      await readyImage(page)
      await noOverflow(page)
      await button(page, 'Vue d’ensemble').click()
    }
  }
  expect(requests.some((p) => p.endsWith('.pack'))).toBe(false)
  await page.getByRole('link', { name: 'Fermer la visite 3D' }).click()
  await expect(visit(page)).toBeInViewport()
})
test('Cabinet 3D · l’économie de données attend le choix explicite puis une interruption préserve la navigation', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'connection', { value: { saveData: true } }),
  )
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/cabinet-3d')
  await expect(visit(page)).toHaveAttribute('data-state', 'economy')
  await page.getByRole('button', { name: /Activer la 3D/ }).click()
  await stable(page)
  await button(page, 'Laboratoire').click()
  await expect(model(page)).toHaveAttribute('aria-valuenow', '15')
  await button(page, 'Soir').click()
  await button(page, 'Pièce suivante').click()
  await expect(model(page)).toHaveAttribute('aria-valuenow', '36')
  await model(page).evaluate((c) => c.dispatchEvent(new Event('webglcontextlost')))
  await expect(visit(page)).toHaveAttribute('data-state', 'still')
  await readyImage(page)
  await expect(visit(page).locator('.pv-art img')).toHaveAttribute(
    'src',
    '/pavillon/reception-soir.webp',
  )
  await button(page, 'Pièce suivante').click()
  await expect(visit(page).locator('.pv-art img')).toHaveAttribute('src', '/pavillon/attente-soir.webp')
  await noOverflow(page)
})

test('Le lien du cabinet annonce la pièce et le bon éclairage avant le chargement de la 3D', async ({
  request,
  page,
}) => {
  const sources = new Set<string>()
  for (const place of ['plan' as const, ...rooms.map((r) => r.slug)]) {
    for (const evening of [false, true]) {
      for (const mini of place === 'plan' ? [false, true] : [false]) {
        const view = { place, evening }
        const route = mini ? miniatureAddress(evening) : address(view)
        const extra = mini ? '&piece=reception&apercu=1' : ''
        const response = await request.get(
          route + (route.includes('?') ? '&' : '?') + 'texte=confidentiel' + extra,
        )
        expect(response.ok()).toBe(true)
        const html = await response.text()
        const card = preview(view, mini)
        if (!html.includes('/@vite/client')) {
          expect(html).toContain('<title>' + card.title + '</title>')
          expect(html).toContain('property="og:description" content="' + card.description + '"')
          expect(html).toContain('property="og:image:alt" content="' + card.alt + '"')
          const og = html.match(/property="og:image" content="([^"]+)"/)?.[1]
          expect(og).toBeTruthy()
          expect(new URL(og!).pathname).toBe(card.image)
          expect(html).not.toContain('confidentiel')
        }
        const file = await request.head(card.image)
        expect(file.ok()).toBe(true)
        expect(file.headers()['content-type']).toContain('image/jpeg')
        sources.add(card.image)
      }
    }
  }
  expect(sources.size).toBe(12)
  await page.goto('/cabinet-3d?piece=soins&heure=soir')
  await expect(page).toHaveTitle('Super Orto · Salle de soins · Soir')
  await button(page, 'Jour').click()
  await expect(page).toHaveTitle('Super Orto · Salle de soins')
  await button(page, 'Pièce suivante').click()
  await expect(page).toHaveTitle('Super Orto · Laboratoire')
})
