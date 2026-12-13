import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { button, noOverflow } from './fixture'

const state = (page: Page) => page.locator('.immersion')
const cursor = (page: Page) => page.getByRole('slider', { name: 'Transformation 3D' })
const canvas = (page: Page) => page.locator('.immersion canvas')
async function audit(page: Page) {
  const checks = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(checks.violations.map((v) => [v.id, v.nodes[0].target])).toEqual([])
}
async function capture(page: Page, portrait: boolean) {
  const next = page.waitForEvent('download')
  await button(page, 'Télécharger la vue en PNG').click()
  const file = await next
  const png = sharp(await readFile(await file.path()))
  expect(await png.metadata()).toMatchObject({
    width: portrait ? 1350 : 2160,
    height: portrait ? 2160 : 1350,
    format: 'png',
  })
  const values = await png.resize(420).removeAlpha().raw().toBuffer()
  expect(values.filter((k) => k >= 100).length).toBeGreaterThan(800)
}

test('Immersion · les commandes du premier écran restent visibles et les sculptures se partagent à l’angle choisi', async ({
  page,
  baseURL,
  context,
}) => {
  test.setTimeout(50000)
  const files: string[] = []
  const failures: string[] = []
  page.on('request', (req) => files.push(new URL(req.url()).pathname))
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
  await page.goto('/')
  const link = page.getByRole('link', { name: 'Immersion 3D' })
  await expect(button(page, 'Animer la dent')).toBeVisible({ timeout: 15000 })
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [
    [320, 644],
    [360, 640],
    [380, 660],
    [390, 844],
    [428, 819],
    [540, 844],
    [580, 819],
    [768, 1024],
    [1440, 960],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(link).toBeInViewport({ ratio: 0.99 })
    await noOverflow(page)
  }
  expect(files.filter((s) => /cloud\.worker|ImmersionPage|\/immersion\//.test(s))).toEqual([])
  await link.click()
  await expect(state(page)).toHaveAttribute('data-state', 'live', { timeout: 15000 })
  await expect(button(page, 'Animer les sculptures')).toBeVisible()
  await expect(cursor(page)).toHaveValue('0')
  await button(page, 'L’arcade').click()
  await expect(cursor(page)).toHaveValue('100')
  await expect(cursor(page)).toHaveAttribute('aria-valuetext', 'L’arcade')
  await cursor(page).fill('150')
  await expect(cursor(page)).toHaveAttribute('aria-valuetext', /50 %/)
  await button(page, 'Ambre').click()
  await canvas(page).press('ArrowRight')
  await button(page, 'Copier le lien de cette vue').click()
  const shared = baseURL + '/immersion?vue=1500.262.0.2.0'
  await expect(page.locator('body')).toHaveAttribute('data-clip', shared)
  await capture(page, false)
  const target = await context.newPage()
  try {
    await target.setViewportSize({ width: 390, height: 844 })
    await target.emulateMedia({ reducedMotion: 'no-preference' })
    await target.goto(shared)
    await expect(button(target, 'Animer les sculptures')).toBeVisible({ timeout: 15000 })
    await expect(cursor(target)).toHaveValue('150')
    await expect(button(target, 'Ambre')).toHaveAttribute('aria-pressed', 'true')
    await audit(target)
    await capture(target, true)
    await noOverflow(target)
    await button(target, 'Animer les sculptures').click()
    await expect.poll(async () => Number(await cursor(target).inputValue())).toBeGreaterThan(152)
    await button(target, 'Suspendre la transformation').click()
    await expect(button(target, 'Animer les sculptures')).toBeVisible()
    await target.setViewportSize({ width: 844, height: 390 })
    await noOverflow(target)
    await target.keyboard.press('Escape')
    await expect(target).toHaveURL(baseURL + '/')
  } finally {
    await target.close()
  }
  await page.bringToFront()
  await button(page, 'Réinitialiser la rotation').click()
  await button(page, 'La dent').click()
  await button(page, 'Boréal').click()
  const box = (await canvas(page).boundingBox())!
  await page.mouse.move(box.width * 0.44, box.height * 0.52)
  await page.mouse.down()
  await page.mouse.move(box.width * 0.58, box.height * 0.57, { steps: 5 })
  await page.mouse.up()
  await button(page, 'Copier le lien de cette vue').click()
  await expect(page.locator('body')).toHaveAttribute('data-clip', /vue=0\.[1-9]\d+\.-\d+\.0\.0$/)
  await audit(page)
  expect(failures).toEqual([])
  expect(files.filter((s) => s.startsWith('/api/'))).toEqual([])
})

test('Sans WebGL les trois sculptures restent consultables, le lien se copie à la main', async ({
  page,
  baseURL,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined })
    const get = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (kind: string, ...args: unknown[]) {
        return kind === 'webgl2' ? null : Reflect.apply(get, this, [kind, ...args])
      },
    })
  })
  await page.setViewportSize({ width: 320, height: 644 })
  await page.goto('/immersion')
  await expect(state(page)).toHaveAttribute('data-state', 'still', { timeout: 15000 })
  await expect(cursor(page)).toHaveCount(0)
  for (const name of ['La dent', 'L’arcade', 'Le sourire']) {
    await button(page, name).click()
    const frame = page.getByRole('img', { name: name + ' en points lumineux' })
    await frame.evaluate((img: HTMLImageElement) => img.decode())
    await expect(frame).toBeInViewport()
  }
  await noOverflow(page)
  await button(page, 'Copier le lien de cette vue').click()
  await expect(page.getByLabel('Lien de la vue à copier')).toHaveValue(
    baseURL + '/immersion?vue=2000.0.0.0.0',
  )
  await page.keyboard.press('Escape')
  await expect(page.locator('.imm-share')).toHaveCount(0)
  await audit(page)
  await page.getByRole('link', { name: 'Voir la démo' }).click()
  await expect(page).toHaveURL(baseURL + '/demo')
})
