import { test, expect } from '@playwright/test'
import { connect, removeTestAccount, button, noOverflow } from './fixture'
import type { PatientSummary } from '../shared/models'
import type { FileLibrary } from '../shared/media'
import type { PhotoHistory } from '../shared/annotations'

test('Distance étalonnée, angle et zoom sur la photo fictive avec version et export', async ({
  baseURL,
  page,
}, info) => {
  const a = await connect(page, baseURL!, true)
  try {
    const { api, root } = a
    const patients: PatientSummary[] = await (await api.get(root + '/patients')).json()
    const p = patients.find((p) => p.firstName === 'Louise')!
    const path = root + '/patients/' + p.id + '/files'
    const { files }: FileLibrary = await (await api.get(path)).json()
    await page.setViewportSize({ width: 1440, height: 1030 })
    await page.goto('/app/patients/' + p.id + '?onglet=documents')
    const edit = page.locator('.annotate-photo').and(page.getByRole('button', { name: files[0].title }))
    await edit.click()
    await button(page, 'Mesurer').click()
    const canvas = page.locator('.desk-photo canvas')
    async function place(x: number, y: number) {
      await expect(canvas).toBeVisible()
      const b = (await canvas.boundingBox())!
      await canvas.click({ position: { x: b.width * x, y: b.height * y } })
    }
    await place(0.28, 0.6)
    await place(0.72, 0.6)
    const result = page.locator('.reading strong')
    await expect(result).toHaveCount(1)
    await expect(result.first()).toContainText('px')
    await button(page, 'Échelle').click()
    await page.getByLabel('Longueur de référence en millimètres').fill('12,5')
    await place(0.28, 0.86)
    await place(0.72, 0.86)
    await expect(result.first()).toHaveText('12,5 mm')
    await button(page, 'Angle').click()
    await place(0.59, 0.38)
    await place(0.59, 0.25)
    await expect(button(page, 'Enregistrer une version')).toBeDisabled()
    await place(0.72, 0.25)
    await expect(result.last()).toHaveText('90°')
    await button(page, 'Replacer C · Angle 1').click()
    await place(0.73, 0.41)
    await expect(result.last()).not.toHaveText('90°')
    await button(page, 'Annuler le tracé').click()
    await expect(result.last()).toHaveText('90°')
    await page.screenshot({ path: info.outputPath('mesures.png') })
    await button(page, 'Agrandir la photo').click()
    await expect(button(page, 'Ajuster à la fenêtre')).toHaveText('2×')
    await button(page, 'Déplacer la photo').click()
    const start = await page.locator('.desk-photo').evaluate((el) => el.scrollLeft)
    const box = (await page.locator('.desk-photo').boundingBox())!
    await page.mouse.move(box.x + 175, box.y + 115)
    await page.mouse.down()
    await page.mouse.move(box.x + 250, box.y + 165, { steps: 5 })
    await page.mouse.up()
    expect(await page.locator('.desk-photo').evaluate((el) => el.scrollLeft)).toBeLessThan(start)
    await expect(result.last()).toHaveText('90°')
    await button(page, 'Ajuster à la fenêtre').click()
    const event = page.waitForEvent('download')
    await button(page, 'PDF annoté').click()
    await (await event).saveAs(info.outputPath('mesures.pdf'))
    await button(page, 'Enregistrer une version').click()
    await expect(edit).toContainText('V1')
    const history: PhotoHistory = await (await api.get(path + '/' + files[0].id + '/annotations')).json()
    expect(history.current?.marks.map((m) => m.kind)).toEqual(['distance', 'scale', 'angle'])
    await page.setViewportSize({ width: 320, height: 820 })
    await edit.click()
    await expect(result.last()).toHaveText('90°')
    await button(page, 'Mesurer').click()
    await button(page, 'Retirer Échelle').click()
    await expect(result.first()).toContainText('px')
    await page.screenshot({ path: info.outputPath('mesures-mobile.png') })
    await noOverflow(page)
    expect(
      await page.locator('.modal-body').evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1)
    await canvas.focus()
    await canvas.press('Enter')
    await canvas.press('ArrowDown')
    await canvas.press('Enter')
    await expect(result).toHaveCount(3)
    await button(page, 'Enregistrer une version').click()
    await expect(edit).toContainText('V2')
  } finally {
    await removeTestAccount(a)
  }
})
