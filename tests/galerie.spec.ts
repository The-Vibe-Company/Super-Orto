import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import sharp from 'sharp'
import { button, noOverflow } from './fixture'
import { collection, pathFor, stillFor } from '../src/galerie/collection'

test.use({ hasTouch: true })
const gallery = (p: Page) => p.locator('.galerie')
const carousel = (p: Page) => p.getByRole('group', { name: 'Galerie 3D interactive' })
const live = async (p: Page) => {
  await expect(gallery(p)).toHaveAttribute('data-state', 'live', { timeout: 15000 })
  await expect(carousel(p)).toHaveAttribute('data-live', collection.map((item) => item.key).join(' '), {
    timeout: 20000,
  })
}
async function inspect(page: Page) {
  await noOverflow(page)
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect
    .soft(audit.violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]))
    .toEqual([])
}
function trace(page: Page) {
  const messages: string[] = []
  page.on('pageerror', (e) => messages.push(e.message))
  page.on('request', (req) => {
    if (new URL(req.url()).pathname.startsWith('/api/')) messages.push(req.method() + ' /api/')
  })
  return messages
}

test('Galerie · dix vues en relief, navigation rapide et partage de la vue seule', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(75000)
  const messages = trace(page)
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
  const header = page.locator('.land-header')
  await header.getByRole('link', { name: 'Galerie 3D', exact: true }).click()
  await live(page)
  await expect(button(page, 'Animer la galerie')).toBeVisible()
  await inspect(page)
  const stage = carousel(page)
  const canvas = stage.locator('canvas')
  const capture = async () =>
    sharp(await canvas.screenshot())
      .resize(320)
      .removeAlpha()
      .raw()
      .toBuffer()
  for (const [at, item] of collection.entries()) {
    if (at) await button(page, item.label).click()
    await expect(gallery(page)).toHaveAttribute('data-active', item.key)
    await expect(button(page, item.action[0])).toBeVisible()
    const original = await capture()
    expect(original.filter((c) => c >= 128).length).toBeGreaterThan(460)
    if (at === 0) await stage.press('Space')
    else await button(page, item.action[0]).tap()
    await expect(gallery(page)).toHaveAttribute('data-other', 'true')
    await expect(button(page, item.action[1])).toBeVisible()
    const path = pathFor({ at, other: true })
    await expect(page).toHaveURL(path)
    await expect
      .poll(async () => {
        const next = await capture()
        let diff = 0
        for (let i = 0; i < original.length; i++) if (Math.abs(original[i] - next[i]) > 30) diff++
        return diff
      })
      .toBeGreaterThan(580)
    await button(page, 'Copier le lien de la galerie').click()
    await expect(page.locator('body')).toHaveAttribute('data-clip', baseURL + path)
  }
  await stage.focus()
  await stage.evaluate((el) => {
    for (const key of [
      'Home',
      'ArrowRight',
      'ArrowRight',
      'ArrowRight',
      'ArrowLeft',
      'End',
      'ArrowRight',
      'ArrowRight',
    ]) {
      el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
    }
  })
  await expect(gallery(page)).toHaveAttribute('data-active', 'couleurs')
  await expect(gallery(page)).toHaveAttribute('data-other', 'true')
  await stage.press('Home')
  await expect(button(page, 'Passer au jour')).toBeVisible()
  await button(page, 'Animer la galerie').click()
  await expect(gallery(page)).toHaveAttribute('data-flow', 'true')
  await button(page, 'Mettre la galerie en pause').click()
  await expect(gallery(page)).toHaveAttribute('data-flow', 'false')
  await page.goBack()
  await expect(page).toHaveURL('/')
  await expect(page.locator('#faq .gallery-card')).toHaveAttribute('href', '/galerie')
  expect(messages).toEqual([])
})

test('Galerie · l’objet et sa position suivent le visiteur dans chaque expérience puis au retour', async ({
  page,
}) => {
  test.setTimeout(75000)
  const messages = trace(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await button(page, 'Ouvrir le menu').tap()
  await page.locator('.land-header').getByRole('link', { name: 'Galerie 3D', exact: true }).tap()
  await live(page)
  await inspect(page)
  for (const [at, item] of collection.entries()) {
    if (at) await button(page, 'Objet suivant').tap()
    await expect(gallery(page)).toHaveAttribute('data-active', item.key)
    const b = (await carousel(page).boundingBox())!
    await page.touchscreen.tap(b.x + b.width * 0.5, b.y + b.height * 0.48)
    await expect(gallery(page)).toHaveAttribute('data-other', 'true')
    await page.getByRole('link', { name: item.visit }).tap()
    await expect(page).toHaveURL(item.paths[1])
    if (item.key === 'cabinet') {
      await expect(button(page, 'Soir')).toHaveAttribute('aria-pressed', 'true')
      await button(page, 'Salle de soins').tap()
      await expect(page.locator('.pv-page')).toHaveAttribute('data-place', 'soins')
    } else if (item.key === 'couleurs') {
      await expect(button(page, 'Réunir')).toHaveAttribute('aria-pressed', 'true')
      await button(page, 'Céramique').tap()
      await expect(page).toHaveURL(/\/couleurs\?style=c[a-f0-9]+$/)
    } else if (item.key === 'aligneur') {
      await expect(page.getByRole('slider', { name: 'Position de l’aligneur' })).toHaveValue('100', {
        timeout: 15000,
      })
    } else if (item.key === 'schema') {
      await expect(button(page, 'Ouvert · Vue des deux arcades')).toHaveAttribute(
        'aria-pressed',
        'true',
        { timeout: 15000 },
      )
    } else {
      await expect(page.getByRole('slider', { name: 'Transformation 3D' })).toHaveValue('200', {
        timeout: 15000,
      })
    }
    const back = page.getByRole('link', { name: 'Retour à la galerie' })
    const path = pathFor({ at, other: true })
    await expect(back).toHaveAttribute('href', path)
    await back.tap()
    await expect(page).toHaveURL(path)
    await expect(button(page, item.action[1])).toBeVisible()
    await live(page)
    await noOverflow(page)
  }
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL('/')
  expect(messages).toEqual([])
})

test('Galerie · les dix images, les gestes et les liens fonctionnent sans WebGL', async ({
  page,
  baseURL,
}) => {
  const errors = trace(page)
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (kind: string, ...args: unknown[]) {
        return kind === 'webgl2' ? null : Reflect.apply(get, this, [kind, ...args])
      },
    })
    Object.defineProperty(navigator, 'clipboard', { value: undefined })
  })
  await page.goto('/galerie?objet=cabinet&vue=pose&dossier=exemple#note')
  await expect(gallery(page)).toHaveAttribute('data-state', 'still')
  await button(page, 'Copier le lien de la galerie').click()
  const input = page.getByLabel('Lien de la galerie', { exact: true })
  await expect(input).toHaveValue(baseURL + '/galerie?objet=cabinet')
  await expect(input).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(input).toHaveCount(0)
  for (const [at, item] of collection.entries()) {
    if (at) await page.keyboard.press('ArrowRight')
    const image = carousel(page).locator('[data-orb="' + item.key + '"]')
    for (const other of [false, true]) {
      if (other) await button(page, item.action[0]).tap()
      await expect(image).toBeVisible()
      await expect(image).toHaveAttribute('src', stillFor(item.key, other))
      await image.evaluate((img: HTMLImageElement) => img.decode())
      await expect(page.getByRole('link', { name: item.visit })).toHaveAttribute(
        'href',
        item.paths[+other],
      )
    }
  }
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [530, 740],
    [768, 1024],
    [844, 390],
    [926, 786],
    [1140, 760],
    [1440, 960],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await noOverflow(page)
    await expect(button(page, 'Reformer la dent')).toBeInViewport({ ratio: 0.99 })
    await expect(button(page, 'Objet précédent')).toBeInViewport({ ratio: 0.99 })
    await expect(button(page, 'Objet suivant')).toBeInViewport({ ratio: 0.99 })
  }
  await page.setViewportSize({ width: 390, height: 844 })
  const b = (await carousel(page).boundingBox())!
  await page.mouse.move(b.x + b.width * 0.76, b.y + b.height * 0.48)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width * 0.32, b.y + b.height * 0.5, { steps: 9 })
  await page.mouse.up()
  await expect(gallery(page)).toHaveAttribute('data-active', 'cabinet')
  await expect(button(page, 'Passer au jour')).toBeVisible()
  await inspect(page)
  expect(errors).toEqual([])
})

test('Galerie · l’économie de données attend un geste et conserve la sélection en cas d’interruption', async ({
  page,
}) => {
  test.setTimeout(50000)
  const errors = trace(page)
  const jobs: string[] = []
  page.on('worker', (worker) => jobs.push(worker.url()))
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'connection', { value: { saveData: true } }),
  )
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 1200, height: 860 })
  await page.goto('/galerie?objet=schema&vue=ouvert')
  await expect(gallery(page)).toHaveAttribute('data-state', 'economy')
  await expect(carousel(page).locator('[data-orb=schema]')).toBeVisible()
  expect(jobs).toEqual([])
  await button(page, 'Charger la 3D').click()
  await live(page)
  await expect(gallery(page)).toHaveAttribute('data-flow', 'true')
  await button(page, 'Mettre la galerie en pause').click()
  await expect(gallery(page)).toHaveAttribute('data-flow', 'false')
  await expect(button(page, 'Rapprocher les arcades')).toBeVisible()
  const changed = await carousel(page)
    .locator('canvas')
    .evaluate((canvas: HTMLCanvasElement) => {
      const ext = canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')
      if (!ext) return false
      ext.loseContext()
      return true
    })
  expect(changed).toBe(true)
  await expect(gallery(page)).toHaveAttribute('data-state', 'still')
  await expect(carousel(page).locator('[data-orb=schema]')).toHaveAttribute(
    'src',
    stillFor('schema', true),
  )
  await expect(button(page, 'Rapprocher les arcades')).toBeVisible()
  await button(page, 'Objet suivant').tap()
  await expect(page.getByRole('link', { name: 'Lancer l’immersion' })).toHaveAttribute(
    'href',
    '/immersion',
  )
  expect(errors).toEqual([])
})

test('Galerie · la première vue reste manipulable pendant le chargement de la maquette', async ({
  page,
}) => {
  test.setTimeout(50000)
  const messages = trace(page)
  let unlock!: () => void
  const pause = new Promise<void>((resolve) => {
    unlock = resolve
  })
  await page.route(/\.pack(\?|$)/, async (route) => {
    await pause
    await route.continue()
  })
  try {
    await page.goto('/galerie', { waitUntil: 'domcontentloaded' })
    const opening = carousel(page).locator('[data-orb=cabinet]')
    await expect(opening).toHaveAttribute('src', stillFor('cabinet', false, true))
    await opening.evaluate((img: HTMLImageElement) => img.decode())
    await expect(opening).toBeVisible()
    await button(page, 'Objet suivant').tap()
    await expect(button(page, 'Séparer les pièces')).toBeVisible()
    await button(page, 'Séparer les pièces').tap()
    await expect(gallery(page)).toHaveAttribute('data-other', 'true')
    await expect(carousel(page).locator('[data-orb=couleurs]')).toHaveAttribute(
      'src',
      stillFor('couleurs', true, true),
    )
  } finally {
    unlock()
  }
  await live(page)
  await expect(gallery(page)).toHaveAttribute('data-active', 'couleurs')
  await expect(button(page, 'Réunir les pièces')).toBeVisible()
  await expect(carousel(page).locator('[data-orb]:visible')).toHaveCount(0)
  expect(messages).toEqual([])
})
