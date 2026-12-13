import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import { strFromU8, unzipSync } from 'fflate'
import { PDFDocument } from 'pdf-lib'
import { button, noOverflow } from './fixture'
import { collection } from '../src/galerie/collection'
import { sequence } from '../src/salon/sequence'

const slide = (p: Page, id: string) => expect(p.locator('.salon')).toHaveAttribute('data-id', id)
const ready = (p: Page) =>
  expect(p.locator('.salon [data-state]')).toHaveAttribute('data-state', 'live', { timeout: 15000 })
async function fit(p: Page) {
  await p.evaluate(() => document.fonts.ready)
  await noOverflow(p)
  await expect(p.getByRole('button', { name: 'Scène suivante' })).toBeInViewport({ ratio: 0.98 })
}
async function audit(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect
    .soft(
      result.violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary])]),
    )
    .toEqual([])
}
test('Projection · du film aux pièces et aux écrans commentés, sans requête au cabinet', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(80000)
  const errors: string[] = [],
    internal: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (req) => {
    const url = new URL(req.url())
    if (url.pathname.startsWith('/api/')) internal.push(url.pathname)
  })
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto('/film')
  await page.getByRole('link', { name: 'Mode présentation' }).click()
  await slide(page, 'ouverture')
  await ready(page)
  await fit(page)
  await audit(page)
  await button(page, 'Visiter en 3D').click()
  await slide(page, 'cabinet')
  await ready(page)
  await button(page, 'Visiter Salle de soins').click()
  await slide(page, 'piece-soins')
  await button(page, 'Passer au soir').click()
  await expect(page.locator('.salon')).toHaveAttribute('data-night', 'true')
  await audit(page)
  await button(page, 'Présenter la consultation').click()
  await slide(page, 'consultation')
  await expect(page.locator('.sh-lit>img')).toHaveAttribute('src', '/visite/consultation.webp')
  await page.locator('.sh-pin').nth(1).click()
  await expect(page.locator('.sh-scenes button').nth(1)).toHaveAttribute('aria-expanded', 'true')
  await button(page, 'Loupe').click()
  await expect(page.locator('.sh-magnifier')).toBeVisible()
  await button(page, 'Téléphone').click()
  await expect(page.locator('.sh-lit>img')).toHaveAttribute('src', '/visite/consultation-mobile.webp')
  await page.keyboard.press('ArrowRight')
  await slide(page, 'imagerie')
  await expect(page.locator('.sh-lit>img')).toHaveAttribute('src', '/visite/imagerie-mobile.webp')
  await button(page, 'Sommaire').click()
  const menu = page.getByRole('dialog', { name: 'Sommaire' })
  await expect(menu.locator('nav button')).toHaveCount(sequence.length)
  await audit(page)
  await menu.getByRole('button', { name: /Agenda/ }).click()
  await slide(page, 'agenda')
  await expect(page).toHaveURL(baseURL + '/presentation#agenda')
  await page.reload()
  await slide(page, 'agenda')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await slide(page, 'agenda')
  await page.locator('.sh-pin').nth(2).click()
  await fit(page)
  await audit(page)
  await page.keyboard.press('End')
  await slide(page, 'invitation')
  await expect(page.getByRole('link', { name: 'Ouvrir la démo' })).toHaveAttribute(
    'href',
    baseURL + '/demo',
  )
  await expect(page.getByAltText('Code QR vers la démo publique')).toHaveJSProperty('naturalWidth', 588)
  await page.keyboard.press('l')
  await expect(button(page, 'Arrêter la boucle')).toBeVisible()
  await button(page, 'Arrêter la boucle').click()
  await button(page, 'Scène suivante').click()
  await slide(page, 'ouverture')
  await fit(page)
  expect(errors).toEqual([])
  expect(internal).toEqual([])
})
test('Projection · emporter les dix fichiers ou la fiche A4 seule sur petit écran', async ({
  page,
  request,
}, info) => {
  test.setTimeout(90000)
  const downloads: string[] = []
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname
    if (path.startsWith('/super-orto-') && /\.(pdf|html|zip)$/.test(path)) downloads.push(path)
  })
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/presentation#agenda')
  await button(page, 'Emporter la présentation hors ligne').click()
  const dialog = page.getByRole('dialog', { name: 'La visite à emporter' })
  await expect(dialog.getByRole('link')).toHaveCount(3)
  await page.evaluate(() => document.fonts.ready)
  await audit(page)
  await noOverflow(page)
  expect(await dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThan(2)
  expect(downloads).toEqual([])
  const guide = dialog.getByRole('link', { name: /Télécharger la fiche/ })
  await expect(guide).toBeInViewport({ ratio: 0.98 })
  await expect(guide).toHaveAttribute('download', 'Super-Orto-visite.pdf')
  const pdf = await request.get('/super-orto-visite.pdf')
  expect(pdf.headers()['content-type']).toContain('application/pdf')
  const paper = await pdf.body()
  expect(paper.byteLength).toBeLessThan(1_200_000)
  const pages = await PDFDocument.load(paper)
  expect(pages.getPageCount()).toBe(2)
  for (const p of pages.getPages()) {
    expect(Math.round((p.getWidth() * 25.4) / 72)).toBe(210)
    expect(Math.round((p.getHeight() * 25.4) / 72)).toBe(297)
  }
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('link', { name: /Tout télécharger/ }).click(),
  ])
  expect(file.suggestedFilename()).toBe('Super-Orto-kit.zip')
  const path = info.outputPath(file.suggestedFilename())
  await file.saveAs(path)
  const zipped = await readFile(path)
  expect(zipped.byteLength).toBeLessThan(45_000_000)
  const files = unzipSync(zipped)
  const names = [
    'LISEZ-MOI.txt',
    'Super-Orto.html',
    'Super-Orto-visite.pdf',
    'Super-Orto-3D.mp4',
    'Super-Orto-3D-vertical.mp4',
    'Super-Orto-3D.vtt',
    'Super-Orto-3D-vertical.vtt',
    'Super-Orto-carte-nebuleuse.png',
    'Super-Orto-carte-nebuleuse-a-plier.pdf',
    'Super-Orto-carte-nebuleuse-recto-verso.pdf',
  ]
  expect(
    Object.keys(files)
      .filter((name) => !name.endsWith('/'))
      .sort(),
  ).toEqual(names.map((name) => 'Super-Orto/' + name).sort())
  const get = (name: string) => files['Super-Orto/' + name]
  expect(paper.equals(get('Super-Orto-visite.pdf'))).toBe(true)
  expect(strFromU8(get('LISEZ-MOI.txt'))).toContain('Super-Orto.html')
  const html = get('Super-Orto.html')
  expect(strFromU8(html.subarray(0, 15))).toBe('<!doctype html>')
  expect(html.byteLength).toBeGreaterThan(12_000_000)
  for (const side of ['', '-vertical']) {
    const movie = 'Super-Orto-3D' + side
    expect(get(movie + '.mp4').byteLength).toBeGreaterThan(7_000_000)
    expect(strFromU8(get(movie + '.vtt'))).toContain('WEBVTT')
  }
})
test('Projection · le fichier téléchargé se rouvre entièrement hors connexion, 3D, film et code QR compris', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(85000)
  await page.goto('/presentation#agenda')
  await button(page, 'Emporter la présentation hors ligne').click()
  const dialog = page.getByRole('dialog', { name: 'La visite à emporter' })
  await expect(dialog).toContainText('Aucun dossier')
  await audit(page)
  const waiting = page.waitForEvent('download')
  await dialog.getByRole('link', { name: 'Télécharger la présentation' }).click()
  const item = await waiting
  expect(item.suggestedFilename()).toBe('Super-Orto.html')
  const path = info.outputPath('Super-Orto.html')
  await item.saveAs(path)
  const text = await readFile(path, 'utf8')
  expect(text.startsWith('<!doctype html>')).toBe(true)
  expect(text.length).toBeGreaterThan(12000000)
  expect(text.length).toBeLessThan(23500000)
  const independent = await browser.newContext({
    offline: true,
    viewport: { width: 1366, height: 768 },
    reducedMotion: 'reduce',
  })
  const other = await independent.newPage()
  const outside: string[] = [],
    errors: string[] = []
  other.on('pageerror', (e) => errors.push(e.message))
  other.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 140))
  })
  other.on('request', (request) => {
    if (/^https?:/.test(request.url())) outside.push(request.url().slice(0, 105))
  })
  try {
    await other.goto(pathToFileURL(path).href)
    await ready(other)
    await expect(other.locator('.sh-head')).toContainText('Édition hors ligne')
    await expect(button(other, 'Emporter la présentation hors ligne')).toHaveCount(0)
    await other.getByRole('button', { name: /Le film/ }).click()
    const movie = other.locator('video')
    await expect(movie).toHaveJSProperty('videoWidth', 1920)
    await expect(movie).toHaveJSProperty('duration', 32)
    await expect.poll(() => movie.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.1)
    await button(other, 'Lire en boucle sans son').click()
    await expect(movie).toHaveJSProperty('muted', true)
    await movie.evaluate((v: HTMLVideoElement) => {
      v.currentTime = 31.8
    })
    await slide(other, 'cabinet')
    await ready(other)
    await button(other, 'Arrêter la boucle').click()
    for (const s of sequence.slice(3)) {
      await button(other, 'Scène suivante').click()
      await slide(other, s.id)
      await fit(other)
      if (s.kind === 'cabinet') {
        await ready(other)
        await button(other, 'Passer au soir').click()
        await button(other, 'Passer au jour').click()
      }
      if (s.kind === 'phone') {
        await button(other, 'Zoé').click()
        await button(other, '17:30').click()
        await button(other, 'Changer d’horaire').click()
        await button(other, '16:30').click()
        await button(other, 'Confirmer la réservation').click()
        await expect(other.locator('.relay-receipt')).toContainText('16:30')
        await button(other, 'Passer au jour J').click()
        await button(other, 'Signaler mon arrivée').click()
        await button(other, 'Oui, je suis sur place').click()
        await button(other, 'Appeler Zoé au fauteuil 2').click()
        await expect(other.locator('.sh-phone-heading')).toContainText(
          'A02 · Zoé rejoint le fauteuil 2.',
        )
        await expect(other.locator('.relay-number')).toContainText('Fauteuil 2')
      }
      if (s.kind === 'gallery') {
        await ready(other)
        const sky = other.locator('.sh-sky')
        await expect(sky).toHaveAttribute('data-live', collection.map((item) => item.key).join(' '), {
          timeout: 18500,
        })
        await button(other, 'Objet suivant').click()
        await button(other, 'Séparer les pièces').click()
        await expect(button(other, 'Réunir les pièces')).toBeVisible()
        await button(other, 'Objet suivant').click()
        await button(other, 'Poser l’aligneur').click()
        await button(other, 'Suivi des aligneurs').click()
        await slide(other, 'parcours')
        await button(other, 'Retour à la galerie').click()
        await slide(other, 'galerie')
        await expect(button(other, 'Écarter l’aligneur')).toBeVisible()
      }
      if (s.kind === 'crystal') {
        await ready(other)
        await expect(other.locator('.sh-crystal')).toHaveAttribute('data-layers', 'ready', {
          timeout: 14000,
        })
        await button(other, 'Nacre').click()
        const gap = other.getByRole('slider', { name: 'Écartement des lamelles' })
        await gap.press('ArrowLeft')
        await expect(gap).toHaveValue('99')
        await button(other, 'Nébuleuse').click()
        await expect(other.locator('.sh-crystal canvas')).toHaveAttribute('data-finish', '3')
        await button(other, 'Réunir les lamelles').click()
        await expect(gap).toHaveValue('0')
        await button(other, 'Déployer le cristal').click()
      }
      if (s.kind === 'software') {
        const picture = other.locator('.sh-lit>img')
        await expect(picture).toHaveJSProperty('naturalWidth', 1440)
        await button(other, 'Téléphone').click()
        await expect(picture).toHaveJSProperty('naturalWidth', 390)
        await button(other, 'Ordinateur').click()
      }
    }
    await expect(other.getByRole('link', { name: 'Ouvrir la démo' })).toHaveAttribute(
      'href',
      'https://super-orto-production.up.railway.app/demo',
    )
    await expect(other.getByAltText('Code QR vers la démo publique')).toHaveJSProperty(
      'naturalWidth',
      588,
    )
    await other.locator('.sh-ticket img').screenshot({ path: info.outputPath('invitation.png') })
    await button(other, 'Revoir').click()
    await ready(other)
    expect(outside).toEqual([])
    expect(errors).toEqual([])
  } finally {
    await independent.close()
  }
})
test('Projection · le téléphone en autonomie suit la boucle, puis la main et le clavier', async ({
  page,
}) => {
  const api: string[] = []
  page.on('request', (req) => {
    if (new URL(req.url()).pathname.startsWith('/api/')) api.push(req.url())
  })
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (kind: string, ...options: unknown[]) {
        return kind.startsWith('webgl') ? null : Reflect.apply(get, this, [kind, ...options])
      },
    })
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/presentation#telephone')
  await slide(page, 'telephone')
  await expect(page.locator('.hand-stage')).toHaveAttribute('data-shell', 'plain')
  await audit(page)
  await page.keyboard.press('l')
  const desk = page.locator('.relay-desk')
  await expect(desk).toHaveAttribute('data-step', 'confirmed', { timeout: 6200 })
  await button(page, 'Retourner le téléphone').press('ArrowRight')
  await expect(button(page, 'Lire en boucle sans son')).toBeVisible()
  await slide(page, 'telephone')
  await button(page, 'Voir l’écran des rendez-vous').click()
  await page.setViewportSize({ width: 320, height: 568 })
  await fit(page)
  await button(page, 'Passer au jour J').click()
  await button(page, 'Signaler mon arrivée').click()
  await button(page, 'Retour').click()
  await button(page, 'Signaler mon arrivée').click()
  await button(page, 'Oui, je suis sur place').press('Enter')
  const call = button(page, 'Appeler Jade au fauteuil 1')
  await expect(call).toBeFocused()
  await call.press('Enter')
  await expect(page.locator('.relay-number')).toContainText('Fauteuil 1')
  await button(page, 'Voir le rendez-vous de Zoé').click()
  await page.setViewportSize({ width: 667, height: 375 })
  await fit(page)
  await button(page, '17:30').click()
  await button(page, 'Confirmer la réservation').click()
  await expect(desk).toContainText('17:30')
  await page.setViewportSize({ width: 390, height: 844 })
  await fit(page)
  await button(page, 'Recommencer la scène famille').click()
  await expect(desk).toHaveAttribute('data-step', 'asked')
  await expect(desk).toContainText('Jade')
  await button(page, 'Scène suivante').click()
  await slide(page, 'galerie')
  expect(api).toEqual([])
})
test('Projection · les quatre pièces restent disponibles en images avec WebGL désactivé sur téléphone', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (kind: string, ...options: unknown[]) {
        return kind.startsWith('webgl') ? null : Reflect.apply(get, this, [kind, ...options])
      },
    })
  })
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/presentation#patient/123')
  await slide(page, 'ouverture')
  await fit(page)
  await button(page, 'Visiter en 3D').click()
  await expect(page.locator('.sh-model')).toHaveAttribute('data-state', 'still')
  for (const room of ['reception', 'attente', 'soins', 'laboratoire']) {
    await page.locator('[data-pv-pin=' + room + ']').click()
    await slide(page, 'piece-' + room)
    await button(page, 'Passer au soir').click()
    await expect(page.locator('.sh-azur img')).toHaveAttribute('src', '/pavillon/' + room + '-soir.webp')
    await page.locator('.sh-azur img').evaluate((img: HTMLImageElement) => img.decode())
    await fit(page)
    await button(page, 'Passer au jour').click()
    await page.getByRole('button', { name: /Plan du cabinet/ }).click()
  }
  await page.setViewportSize({ width: 844, height: 390 })
  await fit(page)
  await page.keyboard.press('s')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Agenda/ })
    .click()
  await slide(page, 'agenda')
  await fit(page)
})
test('Projection · les flèches agissent sur les bulles et le cristal, avec retour depuis chaque écran', async ({
  page,
}) => {
  test.setTimeout(80000)
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/presentation#galerie')
  await slide(page, 'galerie')
  await ready(page)
  const sky = page.getByRole('group', { name: 'Explorer les objets 3D' })
  await expect(sky).toHaveAttribute('data-live', collection.map((item) => item.key).join(' '), {
    timeout: 17000,
  })
  await audit(page)
  const gallery = page.locator('.sh-collection')
  const ids = ['cabinet', 'couleurs', 'parcours', 'schema', 'cristal']
  for (const [i, s] of collection.entries()) {
    if (i > 0) await sky.press('ArrowRight')
    await expect(gallery).toHaveAttribute('data-active', s.key)
    await sky.press('Space')
    await expect(button(page, s.action[1])).toBeVisible()
    await page.locator('.sh-collection .sh-cta').click()
    await slide(page, ids[i])
    if (ids[i] === 'cabinet') await expect(button(page, 'Passer au jour')).toBeVisible()
    await fit(page)
    await button(page, 'Retour à la galerie').click()
    await expect(gallery).toHaveAttribute('data-active', s.key)
    await expect(gallery).toHaveAttribute('data-other', 'true')
    if (i === 1) await page.setViewportSize({ width: 390, height: 844 })
  }
  await sky.press('Home')
  await expect(gallery).toHaveAttribute('data-active', 'cabinet')
  await button(page, 'Lire en boucle sans son').click()
  await expect(gallery).toHaveAttribute('data-other', 'true', { timeout: 6500 })
  await button(page, 'Objet suivant').click()
  await expect(button(page, 'Lire en boucle sans son')).toBeVisible()
  await button(page, 'Scène suivante').click()
  await slide(page, 'cristal')
  await ready(page)
  await expect(page.locator('.sh-crystal')).toHaveAttribute('data-layers', 'ready', { timeout: 12000 })
  await fit(page)
  await audit(page)
  const crystal = page.getByRole('slider', { name: 'Rotation de la dent en 3D' })
  await crystal.press('ArrowRight')
  await expect(crystal).toHaveAttribute('aria-valuenow', '15')
  const gap = page.getByRole('slider', { name: 'Écartement des lamelles' })
  await gap.press('Home')
  await expect(gap).toHaveValue('0')
  await gap.press('ArrowRight')
  await expect(gap).toHaveValue('1')
  await gap.press('End')
  await expect(gap).toHaveValue('100')
  await page.keyboard.press('l')
  await expect(gap).toHaveValue('0')
  await expect(gap).toHaveValue('100', { timeout: 4000 })
  await expect(button(page, 'Nacre')).toHaveAttribute('aria-pressed', 'true', { timeout: 5000 })
  await button(page, 'Empreinte').click()
  await expect(button(page, 'Lire en boucle sans son')).toBeVisible()
  await button(page, 'Scène suivante').click()
  await slide(page, 'invitation')
  expect(errors).toEqual([])
})

test('Projection · les illustrations de secours restent réglables sans WebGL', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (type: string, ...args: unknown[]) {
        return type.startsWith('webgl') ? null : Reflect.apply(get, this, [type, ...args])
      },
    })
  })
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/presentation#galerie')
  await expect(page.locator('.sh-collection')).toHaveAttribute('data-state', 'still')
  await button(page, 'Passer au soir').click()
  await expect(page.locator('[data-orb=cabinet]')).toHaveAttribute('src', '/galerie/cabinet-bis.webp')
  await button(page, 'Plan du cabinet').click()
  await fit(page)
  await page.keyboard.press('Escape')
  await expect(button(page, 'Passer au jour')).toBeVisible()
  await button(page, 'Scène suivante').click()
  await expect(page.locator('.sh-crystal')).toHaveAttribute('data-state', 'still')
  await button(page, 'Empreinte').click()
  const gap = page.getByRole('slider', { name: 'Écartement des lamelles' })
  await gap.press('ArrowLeft')
  await expect(gap).toHaveValue('90')
  await expect(page.locator('.sh-still')).toHaveAttribute('src', '/lamelles/empreinte-90.webp')
  await page.locator('.sh-still').evaluate((img: HTMLImageElement) => img.decode())
  await fit(page)
  await page.setViewportSize({ width: 812, height: 375 })
  await fit(page)
  await audit(page)
})
test('Sommaire compact, choix au clavier et parcours des fauteuils', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/presentation#passages')
  await slide(page, 'passages')
  const menu = page.getByRole('dialog', { name: 'Sommaire' })
  const selected = menu.locator('nav [aria-current=step]')
  const buttons = menu.locator('nav button')
  await page.keyboard.press('s')
  await expect(selected).toBeFocused()
  await expect(selected).toContainText('Passages')
  await page.keyboard.press('End')
  await expect(buttons.last()).toBeFocused()
  await expect(buttons.last()).toBeInViewport()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowDown')
  await expect(buttons.nth(2)).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(buttons.nth(3)).toBeFocused()
  await page.keyboard.press('Enter')
  await slide(page, 'piece-reception')
  const go = button(page, 'Suivre les passages')
  await expect(go).toBeInViewport({ ratio: 0.97 })
  await go.click()
  await slide(page, 'passages')
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [641, 780],
    [768, 1024],
    [844, 390],
    [1064, 720],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    await page.keyboard.press('s')
    await expect(selected).toBeFocused()
    await expect(selected).toBeInViewport()
    await page.evaluate(() => document.fonts.ready)
    expect(
      await menu
        .locator('nav')
        .evaluate((box) =>
          [box, ...box.querySelectorAll('button')]
            .filter((e) => e.scrollWidth - e.clientWidth > 1)
            .map((e) => e.tagName + ':' + e.textContent?.slice(0, 20)),
        ),
    ).toEqual([])
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
    await noOverflow(page)
  }
})
