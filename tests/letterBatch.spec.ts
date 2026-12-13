import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'
import { today } from '../shared/dates'
import type { Letter } from '../shared/letters'
import { connect, button, noOverflow, removeTestAccount } from './fixture'

test('Courriers groupés, séparation recto verso, feuille entamée puis remise manuelle', async ({
  baseURL,
  page,
}, testInfo) => {
  const account = await connect(page, baseURL!, true)
  try {
    const { api, root } = account
    const path = root + '/letters'
    const list = async (): Promise<Letter[]> => (await api.get(path)).json()
    const [draft] = (await list()).filter((l) => l.status === 'draft')
    expect(
      (
        await api.patch(path + '/' + draft.id, { data: { version: draft.version, to: 'ready' } })
      ).status(),
    ).toBe(200)
    await page.setViewportSize({ width: 320, height: 820 })
    await page.goto('/app/correspondants/courriers')
    await button(page, 'Impression groupée').click()
    await button(page, 'Tout sélectionner').click()
    const save = async (name: string, file: string) => {
      const download = page.waitForEvent('download')
      await button(page, name).click()
      const output = await download
      await output.saveAs(testInfo.outputPath(file + '.pdf'))
      return (await PDFDocument.load(await readFile(await output.path()))).getPageCount()
    }
    expect(await save('Télécharger les courriers', 'duplex')).toBe(3)
    await page.getByLabel('Impression recto verso').uncheck()
    expect(await save('Télécharger les courriers', 'simple')).toBe(2)
    await button(page, 'Étiquettes').click()
    await button(page, 'Commencer à l’étiquette 14').click()
    await expect(page.getByLabel('Première étiquette disponible')).toHaveValue('13')
    expect(await save('Télécharger les étiquettes', 'etiquettes')).toBe(2)
    await noOverflow(page)
    expect((await list()).filter((l) => l.status === 'ready')).toHaveLength(2)
    await button(page, 'Remise').click()
    await expect(button(page, 'Confirmer la remise')).toBeDisabled()
    await page.getByRole('combobox', { name: 'Canal' }).selectOption('Courrier postal')
    await page.getByLabel('Je confirme que les courriers').check()
    await button(page, 'Confirmer la remise').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect((await list()).filter((l) => l.status === 'delivered')).toHaveLength(3)
    const log = await (await api.get(path + '/' + draft.id + '/events')).json()
    expect(log).toMatchObject([{ kind: 'delivered', channel: 'Courrier postal', on: today() }])
    await noOverflow(page)
  } finally {
    await removeTestAccount(account)
  }
})
test('Une version périmée ou la présence d’un brouillon empêche la remise groupée', async ({
  baseURL,
  page,
}) => {
  const account = await connect(page, baseURL!, true)
  try {
    const { api, root } = account
    const path = root + '/letters'
    const all: Letter[] = await (await api.get(path)).json()
    const draft = all.find((l) => l.status === 'draft')!
    const valid = all.find((l) => l.status === 'ready')!
    const items = [valid, draft].map(({ id, version }) => ({ id, version }))
    const payload = {
      items,
      action: 'deliver',
      confirmed: true,
      day: today(),
      channel: 'Remise en main propre',
    }
    const send = () => api.post(path + '/batch', { data: payload })
    expect((await send()).status()).toBe(409)
    expect(
      (
        await api.patch(path + '/' + draft.id, { data: { to: 'ready', version: draft.version } })
      ).status(),
    ).toBe(200)
    expect((await send()).status()).toBe(409)
    items[1].version++
    expect((await api.post(path + '/batch', { data: { ...payload, confirmed: false } })).status()).toBe(
      422,
    )
    expect(
      (await api.post(path + '/batch', { data: { ...payload, items: [items[0], items[0]] } })).status(),
    ).toBe(422)
    const labels = await api.post(path + '/batch', { data: { action: 'labels', items } })
    expect(await labels.json()).toEqual({ labels: [valid.info.recipient, draft.info.recipient] })
    expect(await (await api.get(path + '/' + valid.id + '/events')).json()).toEqual([])
    const deliveries = await Promise.all([send(), send()])
    expect(deliveries.map((r) => r.status()).sort()).toEqual([200, 409])
    for (const item of items)
      expect(await (await api.get(path + '/' + item.id + '/events')).json()).toHaveLength(1)
  } finally {
    await removeTestAccount(account)
  }
})
