import { test, expect, type Page } from '@playwright/test'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import type { PatientSummary } from '../shared/models'
import type { ChartEntry } from '../shared/clinical'

const current = (page: Page) => page.getByRole('slider', { name: 'Version affichée' })
const reading = (page: Page) => page.getByRole('region', { name: 'Relecture du schéma' })
const setup = async (account: Awaited<ReturnType<typeof connect>>) => {
  const people: PatientSummary[] = await (await account.api.get(account.root + '/patients')).json()
  const id = people.find((p) => p.firstName === 'Louise')!.id
  const endpoint = account.root + '/patients/' + id + '/chart'
  return {
    endpoint,
    path: '/app/patients/' + id + '?onglet=schema&vue=3d',
    entries: async (): Promise<ChartEntry[]> => (await account.api.get(endpoint)).json(),
  }
}

test('Schéma en relief · la dent cliquée et son repère suivent les vues et la relecture conserve le brouillon', async ({
  baseURL,
  page,
}) => {
  test.setTimeout(52000)
  const account = await connect(page, baseURL!, true)
  try {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (m) => {
      if (m.type() === 'error' && /WebGL|shader/i.test(m.text())) errors.push(m.text())
    })
    const { path, entries, endpoint } = await setup(account)
    await page.setViewportSize({ width: 1440, height: 960 })
    await page.goto('/app/aujourdhui')
    await expect(button(page, 'Nouveau patient')).toBeVisible()
    await page.keyboard.press('Control+k')
    const field = page.getByRole('textbox', { name: 'Recherche rapide' })
    await field.fill('Schéma 3D de Louise')
    await expect(page.locator('#choice-0')).toContainText('Schéma dentaire 3D')
    await field.press('Enter')
    await expect.poll(() => new URL(page.url()).search).toBe('?onglet=schema&vue=3d')
    await expect(page).toHaveURL(new RegExp(path.replace('?', '\\?') + '$'))
    const model = page.locator('.oto-canvas canvas')
    await expect(model).toBeVisible({ timeout: 15000 })
    await expect(page.locator('.oto-rail button')).toHaveCount(32)
    await button(page, 'Vue de face').click()
    const before = await model.screenshot()
    const box = (await model.boundingBox())!
    await model.click({ position: { x: box.width * 0.46, y: box.height * 0.38 } })
    await expect(button(page, 'Dent 11')).toHaveAttribute('aria-pressed', 'true')
    await button(page, 'Dent 21').press('Space')
    await button(page, 'Plan 2D').click()
    await expect(button(page, 'Dent 21')).toHaveAttribute('aria-pressed', 'true')
    await expect(button(page, 'Dent 11')).toHaveAttribute('aria-pressed', 'true')
    await button(page, 'Attache').click()
    await page.getByLabel('Précisions').fill('Deux repères de démonstration')
    await button(page, 'Appliquer le repère').click()
    await expect(button(page, 'Dent 11 · Attache')).toBeVisible()
    await button(page, 'Vue 3D').click()
    await button(page, 'Vue de face').click()
    await expect(button(page, 'Dent 21 · Attache')).toHaveAttribute('aria-pressed', 'false')
    await page.mouse.move(7, 7)
    expect((await model.screenshot()).equals(before)).toBe(false)
    const currentEntries = await entries()
    expect(currentEntries[0]).toMatchObject({ marking: 'bracket', teeth: [11, 21], version: 3 })
    await button(page, 'Dent 16').click()
    await button(page, 'Bague').click()
    await page.getByLabel('Précisions').fill('Brouillon de test')
    await button(page, 'Versions').click()
    await expect(current(page)).toHaveValue('2')
    await expect(button(page, 'Dent 11')).toBeVisible()
    await expect(button(page, 'Appliquer le repère')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Voir la différence pour la dent 11/ })).toContainText(
      'Deux repères de démonstration',
    )
    await current(page).press('Home')
    await expect(reading(page)).toContainText('Avant le premier repère')
    await expect(button(page, 'Dent 14')).toBeVisible()
    await current(page).press('ArrowRight')
    await expect(button(page, 'Dent 14 · Taquet')).toBeVisible()
    await button(page, 'Temporaires').click()
    await expect(page.locator('.oto-rail button')).toHaveCount(20)
    await button(page, 'Dent 55').click()
    await button(page, 'Revenir à la version actuelle').click()
    await expect(page.getByLabel('Précisions')).toHaveValue('Brouillon de test')
    await expect(button(page, 'Bague')).toHaveAttribute('aria-pressed', 'true')
    await expect(button(page, 'Dent 16')).toHaveAttribute('aria-pressed', 'true')
    await button(page, 'Revoir la version 1').click()
    await expect(current(page)).toBeFocused()
    expect(await entries()).toEqual(currentEntries)
    expect(
      (
        await account.api.post(endpoint, { data: { teeth: [16], version: 3, marking: 'watch' } })
      ).status(),
    ).toBe(201)
    await expect(current(page)).toHaveAttribute('max', '4', { timeout: 14000 })
    await expect(current(page)).toHaveValue('1')
    await button(page, 'Revenir à la version actuelle').click()
    await expect(page.getByLabel('Précisions')).toHaveValue('Brouillon de test')
    await expect(button(page, 'Appliquer le repère')).toBeDisabled()
    await button(page, 'Tout retirer').click()
    await button(page, 'Dent 16 · À surveiller').click()
    await expect(button(page, 'Appliquer le repère')).toBeEnabled()
    expect((await entries()).length).toBe(4)
    await noOverflow(page)
    expect(errors).toEqual([])
  } finally {
    await removeTestAccount(account)
  }
})

test('Les arcades tournent sans sélectionner, les repères temporaires restent isolés et les numéros fonctionnent sans WebGL', async ({
  page,
  baseURL,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    const { path, entries } = await setup(account)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(path)
    const art = page.locator('.oto-canvas canvas')
    await expect(art).toBeVisible({ timeout: 12000 })
    await button(page, 'Temporaires').click()
    const reset = await art.screenshot()
    const box = (await art.boundingBox())!
    await page.mouse.move(box.x + box.width * 0.37, box.y + box.height * 0.49)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.71, box.y + box.height * 0.62, { steps: 5 })
    await page.mouse.up()
    expect((await art.screenshot()).equals(reset)).toBe(false)
    await expect(page.locator('.oto-rail button[aria-pressed=true]')).toHaveCount(0)
    for (const title of [
      'Haut · Isoler l’arcade supérieure',
      'Bas · Isoler l’arcade inférieure',
      'Ouvert · Vue des deux arcades',
    ]) {
      await button(page, title).click()
      await expect(button(page, title)).toHaveAttribute('aria-pressed', 'true')
      await noOverflow(page)
    }
    await button(page, 'Dent 55').click()
    await button(page, 'Absente').click()
    await button(page, 'Appliquer le repère').click()
    await expect(button(page, 'Dent 55 · Absente')).toBeVisible()
    await button(page, 'Dent 55 · Absente').click()
    await button(page, 'Effacer le repère').click()
    await button(page, 'Appliquer le repère').click()
    await expect(button(page, 'Dent 55')).toBeVisible()
    await button(page, 'Revoir la version 3').click()
    await expect(button(page, 'Dent 55 · Absente')).toBeVisible()
    await expect(page.getByRole('button', { name: /Voir la différence pour la dent 55/ })).toContainText(
      'Sans repère',
    )
    await button(page, 'Revenir à la version actuelle').click()
    await page.addInitScript(() => {
      const initial = HTMLCanvasElement.prototype.getContext
      Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
        value: function (kind: string, ...rest: unknown[]) {
          return kind === 'webgl2' ? null : Reflect.apply(initial, this, [kind, ...rest])
        },
      })
    })
    await page.reload()
    await expect(page.locator('.oto')).toHaveAttribute('data-state', 'off')
    await page.setViewportSize({ width: 320, height: 680 })
    await button(page, 'Dent 21').click()
    await noOverflow(page)
    await button(page, 'Plan 2D').click()
    await expect(button(page, 'Dent 21')).toHaveAttribute('aria-pressed', 'true')
    await button(page, 'Revoir la version 3').click()
    await expect(button(page, 'Temporaires')).toHaveAttribute('aria-pressed', 'true')
    await expect(button(page, 'Dent 55 · Absente')).toBeVisible()
    expect((await entries()).length).toBe(4)
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
