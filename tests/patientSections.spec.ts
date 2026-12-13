import { expect, test } from '@playwright/test'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
import type { PatientSummary } from '../shared/models'

test('Fiche patient · souris, clavier et rotation du téléphone gardent des rubriques entières', async ({
  baseURL,
  page,
}, info) => {
  test.setTimeout(52000)
  const account = await connect(page, baseURL!, true)
  try {
    const people: PatientSummary[] = await (await account.api.get(account.root + '/patients')).json()
    const address = '/app/patients/' + people.find((p) => p.firstName === 'Louise')!.id
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.setViewportSize({ width: 1440, height: 940 })
    await page.goto(address)
    const row = page.getByRole('group', { name: 'Rubriques du dossier patient' })
    const previous = button(page, 'Rubriques précédentes')
    const after = button(page, 'Rubriques suivantes')
    const index = button(page, 'Toutes les rubriques du dossier')
    await expect(row.getByRole('button')).toHaveCount(13)
    await page.evaluate(() => document.fonts.ready)
    await expect(previous).toBeDisabled()
    await after.click()
    await expect(previous).toBeEnabled()
    await expect(row.getByRole('button', { name: 'Accords', exact: true })).toBeInViewport({
      ratio: 0.99,
    })
    await expect(row.locator('[aria-pressed=true]')).toHaveText('Dossier')
    await expect(page).toHaveURL(baseURL + address)
    await previous.click()
    await expect(previous).toBeDisabled()
    const selected = row.locator('[aria-pressed=true]')
    await selected.focus()
    await page.keyboard.press('End')
    const last = row.getByRole('button', { name: 'Historique' })
    await expect(last).toBeFocused()
    await expect(last).toBeInViewport({ ratio: 0.99 })
    await expect(after).toBeDisabled()
    await page.keyboard.press('ArrowLeft')
    await expect(row.getByRole('button', { name: 'Tâches' })).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Enter')
    await expect(selected).toHaveText('Historique')
    await expect(page).toHaveURL(baseURL + address + '?onglet=historique')
    for (const width of [320, 390, 844, 680, 681, 1024, 1031, 1180, 1440, 1920, 390]) {
      await page.setViewportSize({ width, height: width === 844 ? 390 : 850 })
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      )
      await expect(selected).toBeInViewport({ ratio: 0.98 })
      const invalid = await row.evaluate((nav) =>
        [...nav.querySelectorAll('.pt-sheet')].some((sheet) => {
          const area = sheet.getBoundingClientRect()
          return [...sheet.querySelectorAll('.pt-caption')].some((label) => {
            const rect = label.getBoundingClientRect()
            return (
              rect.x < area.x - 1 ||
              rect.right > area.right + 1 ||
              label.scrollWidth > label.clientWidth + 1
            )
          })
        }),
      )
      expect(invalid, 'Largeur de ' + width + ' pixels').toBe(false)
      await noOverflow(page)
      if ([320, 390, 1440].includes(width))
        await page
          .locator('.patient-sections')
          .screenshot({ path: info.outputPath('rubriques-' + width + '.png') })
    }
    await index.click()
    const grid = page.getByRole('dialog', { name: 'Rubriques du dossier' })
    await grid.getByRole('button', { name: 'Schéma dentaire' }).click()
    await expect(selected).toHaveText('Schéma dentaire')
    await expect(selected).toBeInViewport({ ratio: 0.98 })
    await selected.focus()
    await page.keyboard.press('Home')
    await expect(row.getByRole('button', { name: 'Dossier' })).toBeFocused()
    await expect(selected).toHaveText('Schéma dentaire')
    await page.keyboard.press('Enter')
    await expect(selected).toHaveText('Dossier')
    await after.click()
    await index.click()
    await grid.getByRole('button', { name: 'Dossier', exact: true }).click()
    await expect(selected).toBeInViewport({ ratio: 0.98 })
    await expect(previous).toBeDisabled()
    expect(errors).toEqual([])
  } finally {
    await removeTestAccount(account)
  }
})
