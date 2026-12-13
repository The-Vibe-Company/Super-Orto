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
test('Bande-annonce · les six plans, le son et les sous-titres suivent les deux cadrages', async ({
  page,
  baseURL,
}) => {
  const requests = new Set<string>()
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname
    if (path.endsWith('.mp4') || path.endsWith('-chapitres.webp')) requests.add(path)
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const entry = page.getByRole('link', { name: /Regarder la bande-annonce 3D/ })
  await entry.scrollIntoViewIfNeeded()
  expect([...requests]).toEqual([])
  await entry.click()
  await expect(page).toHaveURL(baseURL + '/bande-annonce')
  const v = page.locator('video')
  const time = () => v.evaluate((el: HTMLVideoElement) => el.currentTime)
  await expect.poll(time, { timeout: 10000 }).toBeGreaterThan(0.1)
  await expect(v).toHaveJSProperty('duration', 16)
  await expect(v).toHaveJSProperty('videoHeight', 1920)
  await expect(v).toHaveJSProperty('muted', false)
  expect([...requests]).toEqual(['/super-orto-3d-vertical.mp4'])
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(v).toHaveJSProperty('videoHeight', 1920)
  await page.setViewportSize({ width: 390, height: 844 })
  await v.evaluate((el: HTMLVideoElement) => {
    el.textTracks[0].mode = 'showing'
  })
  await expect
    .poll(() =>
      v.evaluate((el: HTMLVideoElement) =>
        Array.from(el.textTracks[0].cues || []).map((c) => c.startTime),
      ),
    )
    .toEqual([0, 2.5, 5, 7.5, 10, 12.5])
  await button(page, 'Chapitres et transcription').click()
  const list = page.getByRole('dialog')
  await expect(list.getByRole('listitem')).toHaveCount(6)
  await expect(v).toHaveJSProperty('paused', true)
  await expect(list.locator('time').nth(3)).toHaveText('00:07,5')
  await list.getByRole('button', { name: /Montrer l’aligneur/ }).click()
  await expect.poll(time).toBeGreaterThan(7.5)
  await v.evaluate((el: HTMLVideoElement) => {
    el.pause()
    el.muted = true
    el.volume = 0.35
    el.playbackRate = 1.25
  })
  const at = await time()
  expect(at).toBeLessThan(10)
  await button(page, 'Passer en format horizontal').click()
  await expect(v).toHaveJSProperty('videoWidth', 1920)
  await expect(v).toHaveJSProperty('muted', true)
  await expect(v).toHaveJSProperty('paused', true)
  await expect.poll(async () => Math.abs((await time()) - at)).toBeLessThan(0.25)
  expect(await v.evaluate((el: HTMLVideoElement) => el.volume)).toBeCloseTo(0.35)
  await expect(v).toHaveJSProperty('playbackRate', 1.25)
  await expect.poll(() => v.evaluate((el: HTMLVideoElement) => el.textTracks[0]?.mode)).toBe('showing')
  await button(page, 'Chapitres et transcription').click()
  await expect(list.locator('[aria-current=step]')).toContainText('Montrer l’aligneur')
  await list.getByRole('button', { name: /Choisir ses couleurs/ }).click()
  await expect.poll(time).toBeGreaterThan(10)
  expect([...requests]).toEqual([
    '/super-orto-3d-vertical.mp4',
    '/super-orto-3d-chapitres.webp',
    '/super-orto-3d.mp4',
  ])
  await noOverflow(page)
})

test('Bande-annonce · le lien ne conserve aucune donnée et les éditions restent indépendantes', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(52000)
  const video = page.locator('video')
  const movies: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('.mp4')) movies.push(r.url())
  })
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  for (const [width, height] of [
    [320, 644],
    [375, 780],
    [390, 844],
    [768, 1024],
    [1280, 720],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('/bande-annonce?exemple=1#test')
    await expect(page.getByRole('heading', { name: 'Bande-annonce 3D' })).toBeAttached()
    await expect(button(page, 'Lire la bande-annonce')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const portrait = width / height <= 0.8
    const asset = '/super-orto-3d' + (portrait ? '-vertical' : '')
    await expect(video).toHaveAttribute('poster', asset + '.webp')
    await expect(video).toHaveJSProperty('paused', true)
    const download = page.getByRole('link', {
      name: 'Télécharger la bande-annonce ' + (portrait ? 'verticale' : 'horizontale'),
    })
    await expect(download).toHaveAttribute('href', asset + '.mp4')
    await expect(download).toHaveAttribute('download', '')
    await expect(page.getByRole('link', { name: 'Essayer la démo' })).toBeInViewport({ ratio: 0.97 })
    await noOverflow(page)
    if ([390, 1280].includes(width)) {
      const audit = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect(audit.violations.map((v) => [v.id, v.nodes[0].target])).toEqual([])
    }
  }
  await button(page, 'Copier le lien de la bande-annonce').click()
  await expect(page.getByRole('textbox', { name: 'Lien de la bande-annonce' })).toHaveValue(
    baseURL + '/bande-annonce',
  )
  await button(page, 'Passer en format vertical').click()
  await page.getByRole('link', { name: 'Le film 32 s' }).click()
  await expect(page).toHaveURL(baseURL + '/film')
  await expect(video).toHaveAttribute('poster', '/super-orto-vertical.webp')
  await expect(video).not.toHaveAttribute('src')
  await expect(button(page, 'Lire le film')).toBeVisible()
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await page.getByRole('link', { name: 'Bande-annonce 16 s' }).click()
  await expect(page).toHaveURL(baseURL + '/bande-annonce')
  await expect(video).toHaveAttribute('poster', '/super-orto-3d-vertical.webp')
  await expect(video).not.toHaveAttribute('src')
  expect(movies).toEqual([])
})

test('Bande-annonce · en cas de panne, téléchargement, texte et nouvelle tentative restent possibles', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.route('**/super-orto-3d.mp4', (r) => r.abort('failed'))
  await page.goto('/bande-annonce')
  await button(page, 'Lire la bande-annonce').click()
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('La vidéo n’a pas pu être lue.')
  await expect(alert.getByRole('link')).toHaveAttribute('href', '/super-orto-3d.mp4')
  await button(page, 'Chapitres et transcription').click()
  await expect(page.getByRole('dialog')).toContainText('Douze notes')
  await page.keyboard.press('Escape')
  await page.unroute('**/super-orto-3d.mp4')
  await button(page, 'Réessayer').click()
  await expect
    .poll(() => page.locator('video').evaluate((el: HTMLVideoElement) => el.currentTime), {
      timeout: 10000,
    })
    .toBeGreaterThan(0.05)
  await expect(alert).toHaveCount(0)
})
