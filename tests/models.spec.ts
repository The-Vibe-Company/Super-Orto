import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { button, connect, removeTestAccount, noOverflow } from './fixture'
import { parseStl } from '../shared/stl'
test('Modèle 3D · choisir une dent, exporter le PNG, réimporter le STL et le retrouver dans le dossier', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!)
  const { root, api } = account
  const failures: string[] = []
  page.on('pageerror', (e) => failures.push(e.message))
  try {
    const p = await (
      await api.post(root + '/patients', { data: { firstName: 'Modèle', lastName: 'Exemple' } })
    ).json()
    await page.goto('/app/patients/' + p.id + '?onglet=documents')
    await button(page, 'Démo 3D').click()
    await expect(page.locator('.model-render canvas')).toBeVisible({ timeout: 15000 })
    await button(page, 'Dent 11').click()
    await expect(page.locator('.model-chip')).toContainText('Incisive centrale')
    await button(page, 'Face').click()
    await button(page, 'Zoom avant 3D').click()
    const picture = page.waitForEvent('download')
    await button(page, 'Exporter la vue 3D en PNG').click()
    const png = await readFile(await (await picture).path())
    expect(png[0]).toBe(137)
    expect(png.length).toBeGreaterThan(20000)
    const download = page.waitForEvent('download')
    await button(page, 'Télécharger l’exemple STL').click()
    const buffer = await readFile(await (await download).path())
    expect(parseStl(buffer).length).toBeGreaterThan(100000)
    await button(page, 'Aligneur 3D').click()
    await expect(page.getByRole('slider', { name: 'Position de l’aligneur' })).toBeVisible()
    const sample = page.waitForEvent('download')
    await button(page, 'Télécharger l’arcade seule en STL').click()
    expect(Buffer.compare(await readFile(await (await sample).path()), buffer)).toBe(0)
    await button(page, 'Fermer').click()
    await button(page, 'Ajouter').click()
    await page
      .getByLabel('Fichiers à ajouter')
      .setInputFiles({ name: 'Arcade démo.stl', mimeType: 'model/stl', buffer })
    await button(page, 'Ajouter au dossier').click()
    await expect(page.locator('.doc-stl')).toBeVisible()
    await page.setViewportSize({ width: 375, height: 812 })
    await page.reload()
    await page.locator('.doc-stl').click()
    await expect(page.locator('.model-chip')).toHaveText('Modèle STL', { timeout: 15000 })
    await expect(button(page, 'Aligneur 3D')).toHaveCount(0)
    await expect(button(page, 'Atelier des couleurs')).toHaveCount(0)
    await button(page, 'Maillage').click()
    await expect(button(page, 'Maillage')).toHaveAttribute('aria-pressed', 'true')
    await button(page, 'Rotation').click()
    await button(page, 'Pause').click()
    await noOverflow(page)
    await button(page, 'Fermer').click()
    const original = page.waitForEvent('download')
    await page.getByRole('link', { name: 'Original' }).click()
    expect(Buffer.compare(await readFile(await (await original).path()), buffer)).toBe(0)
    expect(failures).toEqual([])
  } finally {
    await removeTestAccount(account)
  }
})
