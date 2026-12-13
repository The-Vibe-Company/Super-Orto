import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import { button, noOverflow } from './fixture'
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
