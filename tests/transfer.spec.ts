import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { button, connect, noOverflow, removeTestAccount } from './fixture'
test('Importer, contrôler les doublons, filtrer puis exporter', async ({ baseURL, page }) => {
  const account = await connect(page, baseURL!)
  try {
    await page.setViewportSize({ width: 390, height: 850 })
    await page.goto('/app/patients')
    await button(page, 'Importer').click()
    await page
      .getByLabel('Fichier CSV')
      .setInputFiles({
        name: 'demo.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(
          'Nom;Prénom;Naissance\nTest;Lou;12/10/2012\nTest;Lou;12/10/2012\nTest;Théo;01/02/2010',
        ),
      })
    await expect(page.getByRole('dialog')).toContainText('2 valides · 1 à vérifier')
    await page.getByLabel('Ignorer les').check()
    await page.getByLabel('Je confirme').check()
    await button(page, 'Importer 2 dossiers').click()
    await expect(page.locator('.pt-row .person')).toHaveCount(2)
    await noOverflow(page)
    await page.getByLabel('Rechercher dans les patients').fill('theo')
    await button(page, 'Exporter').click()
    const download = page.waitForEvent('download')
    await button(page, 'Télécharger le CSV').click()
    const text = await readFile(await (await download).path(), 'utf8')
    expect(text).toContain('Théo')
    expect(text).not.toContain('Lou')
    const { api, root } = account
    const response = await api.post(root + '/transfer/import', {
      data: {
        demoOnly: true,
        profiles: [
          { firstName: 'Pierre', lastName: 'Unique' },
          { firstName: 'Lou', lastName: 'TEST' },
        ],
      },
    })
    expect(response.status()).toBe(409)
    expect(await (await api.get(root + '/patients')).json()).toHaveLength(2)
  } finally {
    await removeTestAccount(account)
  }
})
