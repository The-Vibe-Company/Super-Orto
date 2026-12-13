import { test, expect } from '@playwright/test'
import { button, noOverflow } from './fixture'
import { AxeBuilder } from '@axe-core/playwright'

test('Le film démarre à la demande depuis la vitrine sans charger l’autre format', async ({
  page,
  baseURL,
}) => {
  const movies = new Set<string>()
  const failures: string[] = []
  page.on('pageerror', (err) => failures.push(err.message))
  page.on('request', (req) => {
    const url = new URL(req.url())
    if (url.pathname.endsWith('.mp4')) movies.add(url.pathname)
  })
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  const link = page.getByRole('link', { name: /Regarder le film/ })
  await expect(link).toHaveAttribute('href', '/film')
  await link.scrollIntoViewIfNeeded()
  await page.evaluate(() => document.fonts.ready)
  expect(movies.size).toBe(0)
  await link.click()
  await expect(page).toHaveURL(baseURL + '/film')
  const video = page.locator('video')
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 10000 })
    .toBeGreaterThan(0.1)
  await expect(video).toHaveJSProperty('duration', 32)
  await expect(video).toHaveJSProperty('videoWidth', 1920)
  expect([...movies]).toEqual(['/super-orto.mp4'])
  await button(page, 'Chapitres et transcription').click()
  await expect(video).toHaveJSProperty('paused', true)
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(8)
  await page.getByRole('button', { name: /Les modèles 3D/ }).click()
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(16)
  await video.evaluate((v: HTMLVideoElement) => {
    v.pause()
    v.muted = true
  })
  const at = await video.evaluate((v: HTMLVideoElement) => v.currentTime)
  await button(page, 'Passer en format vertical').click()
  await expect(video).toHaveJSProperty('videoWidth', 1080)
  await expect(video).toHaveJSProperty('paused', true)
  await expect(video).toHaveJSProperty('muted', true)
  expect(Math.abs((await video.evaluate((v: HTMLVideoElement) => v.currentTime)) - at)).toBeLessThan(
    0.25,
  )
  await video.evaluate((v: HTMLVideoElement) => {
    v.currentTime = 31.7
    return v.play()
  })
  await expect(button(page, 'Revoir')).toBeVisible()
  await button(page, 'Revoir').click()
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeLessThan(3)
  await button(page, 'Passer en format horizontal').click()
  await expect(video).toHaveJSProperty('videoWidth', 1920)
  await expect(video).toHaveJSProperty('paused', false)
  expect(failures).toEqual([])
})

test('Un lien partagé garde la vidéo en pause, propose la bonne affiche et les chapitres accessibles', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(50000)
  const movies: string[] = []
  page.on('request', (req) => {
    if (req.url().endsWith('.mp4')) movies.push(req.url())
  })
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value: string) => {
          document.body.dataset.clip = value
        },
      },
    }),
  )
  for (const [width, height] of [
    [320, 644],
    [375, 780],
    [390, 844],
    [768, 1024],
    [1280, 720],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('/film?visite=123')
    await expect(button(page, 'Lire le film')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const portrait = width / height <= 0.8
    const name = portrait ? 'vertical' : 'horizontal'
    const path = '/super-orto' + (portrait ? '-vertical' : '')
    const down = page.getByRole('link', { name: 'Télécharger le film ' + name })
    await expect(down).toHaveAttribute('href', path + '.mp4')
    await expect(down).toHaveAttribute('download', '')
    await expect(page.locator('video')).toHaveAttribute('poster', path + '.webp')
    await expect(page.locator('video')).toHaveJSProperty('paused', true)
    await expect(page.getByRole('link', { name: 'Essayer la démo' })).toBeInViewport()
    await noOverflow(page)
    const heightDiff = await page
      .locator('.screening-nav')
      .evaluate((bar) =>
        Math.abs(
          bar.children[0].getBoundingClientRect().top -
            bar.lastElementChild!.getBoundingClientRect().top,
        ),
      )
    expect(heightDiff).toBeLessThanOrEqual(5)
    if ([390, 1280].includes(width)) {
      const audit = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect(audit.violations.map((v) => v.id)).toEqual([])
    }
  }
  expect(movies).toEqual([])
  await button(page, 'Copier le lien du film').click()
  await expect(page.locator('body')).toHaveAttribute('data-clip', baseURL + '/film')
  await button(page, 'Chapitres et transcription').click()
  await page.getByRole('button', { name: /Un lien pour la famille/ }).click()
  await expect
    .poll(() => page.locator('video').evaluate((v: HTMLVideoElement) => v.currentTime), {
      timeout: 9000,
    })
    .toBeGreaterThan(20)
  await expect(page.locator('video')).toHaveJSProperty('paused', false)
})
